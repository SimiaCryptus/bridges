import { SWAP, PASS } from '../config.js';

/**
 * Bridges — 2P Turn-Based Online Multiplayer Adapter
 * Connects Bridges' deterministic event-sourced Game engine to window.CognotikMultiplayer.
 */
export function initMultiplayer(app) {
  const mp = window.CognotikMultiplayer;
  if (!mp) {
    return {
      isActive: () => false,
      canActLocal: () => true,
      submitMove: () => false,
      forfeit: () => {},
      voteRematch: () => {},
      copyInviteLink: () => {},
      getState: () => null,
    };
  }

  let ctx = null; // { roomId, mode, settings, seed, round, myUid, players, pending, rematchVotes, lastMoveTs }
  let replaying = false;
  let replayMoves = [];

  function seatIndexForUid(uid) {
    if (!ctx) return -1;
    const raw = ctx.players.findIndex((p) => p.uid === uid);
    if (raw !== 0 && raw !== 1) return -1;
    // Swap seat 0 / seat 1 on odd rematch rounds so first-move advantage alternates
    return raw ^ (ctx.round & 1);
  }

  function seatPlayers() {
    if (!ctx) return [null, null];
    const out = [null, null];
    for (let i = 0; i < Math.min(2, ctx.players.length); i++) {
      out[i ^ (ctx.round & 1)] = ctx.players[i];
    }
    return out;
  }

  function getMySeat() {
    return ctx ? seatIndexForUid(ctx.myUid) : -1;
  }

  function notifyUi() {
    if (!ctx) {
      app.onMpUiUpdate(null);
      return;
    }
    const seats = seatPlayers();
    const mySeat = getMySeat();
    const opp = mySeat === 0 ? seats[1] : mySeat === 1 ? seats[0] : null;
    app.onMpUiUpdate({
      roomId: ctx.roomId,
      round: ctx.round,
      myUid: ctx.myUid,
      mySeat,
      seats,
      waitingForOpponent: ctx.players.length < 2,
      opponentOffline: Boolean(opp && !opp.connected),
      opponentName: opp?.name || null,
      rematchVotedByMe: ctx.rematchVotes.has(ctx.myUid),
      shareUrl: mp.getShareUrl(),
    });
  }

  function startRound() {
    if (!ctx) return;
    ctx.pending = false;
    ctx.lastMoveTs = 0;
    const cfg = app.normalizeConfig({
      ...ctx.settings,
      players: 2,
      outline: ctx.settings.outline === 'hexagon' ? 'rhombus' : ctx.settings.outline,
      goal: ctx.mode === 'go' ? 'go' : ctx.settings.goal === 'fork' ? 'opposite' : ctx.settings.goal,
      seed: ctx.seed,
      bots: ['human', 'human'],
    });
    app.startOnlineBoard(cfg);
    notifyUi();
  }

  function applyMoveValue(move, ts) {
    const game = app.getGame();
    if (!game || game.phase !== 'playing') return;

    // Synchronize Fischer clock from server timestamps when enabled
    const clock = app.getClock();
    if (clock && ctx && ctx.lastMoveTs > 0 && ts > ctx.lastMoveTs && game.plies > 0) {
      const movedSeat = game.seatOf(game.turn);
      const elapsed = (ts - ctx.lastMoveTs) / 1000;
      if (move !== SWAP) {
        clock.remaining[movedSeat] = Math.max(
          0,
          clock.remaining[movedSeat] - elapsed + (app.getConfig().increment || 0)
        );
      }
      clock.last = ts / 1000;
    }
    if (ctx && ts) ctx.lastMoveTs = ts;

    if (move === SWAP) {
      if (game.canSwap()) game.swap();
    } else if (move === PASS) {
      if (game.canPass()) game.pass();
    } else if (Number.isInteger(move) && game.isLegal(move)) {
      game.play(move);
    }
  }

  mp.registerGame({
    gameId: 'bridges',
    modes: [
      { id: 'connect', label: 'Online Duel (2P)', minPlayers: 2, maxPlayers: 2, turnMode: true },
      { id: 'go', label: 'Go on Any Tiling (2P)', minPlayers: 2, maxPlayers: 2, turnMode: true },
    ],
    getSettings: (modeId) => {
      const cfg = app.getConfig();
      return {
        classic: !!cfg.classic,
        tiling: cfg.tiling,
        outline: cfg.outline === 'hexagon' ? 'rhombus' : cfg.outline,
        size: cfg.size,
        players: 2,
        edgeMode: cfg.edgeMode,
        crossingMode: cfg.crossingMode,
        goal: modeId === 'go' ? 'go' : cfg.goal === 'fork' ? 'opposite' : cfg.goal,
        variants: Array.isArray(cfg.variants) ? cfg.variants.slice() : [],
        time: cfg.time || 0,
        increment: cfg.increment || 0,
      };
    },
    applyRoomConfig: ({ roomId, mode, settings, seed, myUid, players }) => {
      ctx = {
        roomId,
        mode: mode || 'connect',
        settings: settings || {},
        seed: seed ?? 1,
        round: 0,
        myUid,
        players: players || [],
        pending: false,
        rematchVotes: new Set(),
        lastMoveTs: 0,
      };
      replaying = true;
      replayMoves = [];
      startRound();
    },
    onPresence: ({ players }) => {
      if (!ctx) return;
      const hadTwo = ctx.players.length >= 2;
      ctx.players = players || [];
      if (!hadTwo && ctx.players.length >= 2) {
        app.toast('Opponent joined — match started!');
      }
      notifyUi();
    },
    onEvent: (ev) => {
      if (!ctx) return;
      const p = ev.payload || {};
      if (typeof p.round === 'number' && p.round !== ctx.round) return;

      if (ev.type === 'turn:move') {
        ctx.pending = false;
        if (ev.replayed && replaying) {
          replayMoves.push(p.move);
          if (ev.ts) ctx.lastMoveTs = ev.ts;
        } else {
          applyMoveValue(p.move, ev.ts);
          notifyUi();
        }
      } else if (ev.type === 'match:forfeit') {
        ctx.pending = false;
        const game = app.getGame();
        if (game && game.phase === 'playing' && (p.seat === 0 || p.seat === 1)) {
          game.timeout(game.colourOf(p.seat));
          const seats = seatPlayers();
          app.toast(`${seats[p.seat]?.name || `Player ${p.seat + 1}`} forfeited`);
        }
        notifyUi();
      } else if (ev.type === 'match:rematch') {
        ctx.rematchVotes.add(ev.senderId);
        if (ctx.rematchVotes.size >= 2) {
          ctx.round += 1;
          ctx.rematchVotes.clear();
          app.toast('Rematch started — seats swapped!');
          startRound();
        } else {
          if (ev.senderId !== ctx.myUid) app.toast('Opponent wants a rematch!');
          notifyUi();
        }
      }
    },
    onReplayEnd: () => {
      if (!replaying) return;
      replaying = false;
      if (replayMoves.length > 0) {
        const game = app.getGame();
        if (game) game.replay(replayMoves);
        replayMoves = [];
      }
      notifyUi();
    },
    onError: ({ code }) => {
      if (!ctx) return;
      ctx.pending = false;
      if (code === 'not_your_turn') app.toast("Wait for your opponent's move");
    },
    onRoomClosed: ({ reason }) => {
      app.toast(`Room closed (${reason || 'ended'})`);
      notifyUi();
    },
    onLeave: () => {
      ctx = null;
      replaying = false;
      replayMoves = [];
      notifyUi();
    },
  });

  return {
    isActive: () => Boolean(ctx),
    canActLocal: () => {
      if (!ctx) return true;
      if (ctx.pending || ctx.players.length < 2) return false;
      const game = app.getGame();
      if (!game || game.phase !== 'playing') return false;
      const mySeat = getMySeat();
      return mySeat >= 0 && mySeat === game.seatOf(game.turn);
    },
    submitMove: (move) => {
      if (!ctx || ctx.pending || ctx.players.length < 2) return false;
      const game = app.getGame();
      if (!game || game.phase !== 'playing') return false;
      if (getMySeat() !== game.seatOf(game.turn)) return false;
      ctx.pending = true;
      return mp.send(
        'turn:move',
        { round: ctx.round, ply: game.plies, move },
        { endTurn: true }
      );
    },
    forfeit: () => {
      if (!ctx) return;
      const mySeat = getMySeat();
      if (mySeat < 0) return;
      mp.send(
        'match:forfeit',
        { round: ctx.round, seat: mySeat },
        { claimKey: `end:${ctx.round}` }
      );
    },
    voteRematch: () => {
      if (!ctx) return;
      mp.send(
        'match:rematch',
        { round: ctx.round },
        { claimKey: `rematch:${ctx.round}:${ctx.myUid}` }
      );
    },
    copyInviteLink: async () => {
      const url = mp.getShareUrl();
      try {
        await navigator.clipboard.writeText(url);
        app.toast('Invite link copied!');
      } catch {
        app.toast('Copy the URL from your address bar');
      }
    },
    getState: () => ctx,
  };
}
