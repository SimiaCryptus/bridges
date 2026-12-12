import { OUTLINES } from '../config.js';
import { connectionDistance } from '../engine/Score.js';
import { formatClock } from '../engine/Clock.js';
import { el } from './dom.js';

/**
 * The in-game panel: whose turn, connection meters, clocks, undo / swap /
 * new / share, and a one-line board summary.  Everything configurable lives
 * in Settings.
 */
export class HUD {
  constructor({
    hudEl,
    toastEl,
    theme,
    onUndo,
    onSwap,
    onPass,
    onNew,
    onCopy,
    onSettings,
    onPause,
    onHelp,
    onResetView,
    onForfeit,
    onRematch,
    onCopyInvite,
  }) {
    this.toastEl = toastEl;
    this.theme = theme;
    this.clock = null;
    this.thinking = -1;
    this.clockEls = [];
    this.mpState = null;
    this.canActOnline = true;
    this.onNew = onNew;
    this.onForfeit = onForfeit;
    this.onRematch = onRematch;
    this.onCopyInvite = onCopyInvite;

    this.classicBadge = el('span', {
      class: 'badge classic-badge',
      text: 'CLASSIC',
      'data-classic-indicator': 'true',
    });
    this.classicBadge.hidden = true;
    this.difficultyBadge = el('span', {
      class: 'badge difficulty-badge',
      text: 'Normal',
      title: 'Grade 10 (Normal)',
      'data-difficulty-indicator': 'true',
    });
    this.difficulty = null;
    this.status = el('div', { class: 'status', role: 'status', 'aria-live': 'polite' });
    this.statusRow = el(
      'div',
      { class: 'status-row' },
      this.status,
      el('div', { class: 'status-badges' }, this.difficultyBadge, this.classicBadge)
    );
    this.mpBanner = el('div', { class: 'mp-banner' });
    this.mpBanner.hidden = true;
    this.seats = el('div', { class: 'seats' });
    this.undoBtn = el('button', {
      type: 'button',
      text: 'Undo',
      title: 'Undo (U / Z)',
      onclick: onUndo,
    });
    this.swapBtn = el('button', { type: 'button', text: 'Swap sides (pie rule)', onclick: onSwap });
    this.swapBtn.hidden = true;
    this.passBtn = el('button', {
      type: 'button',
      text: 'Pass',
      title: 'Pass (P) — the game ends when everyone passes in turn',
      onclick: onPass,
    });
    this.passBtn.hidden = true;
    this.newBtn = el('button', {
      type: 'button',
      text: 'New game',
      title: 'New game (N)',
      onclick: () => {
        if (this.mpState) {
          if (this._lastPhase === 'playing') this.onForfeit?.();
          else this.onRematch?.();
        } else {
          this.onNew?.();
        }
      },
    });
    this.pauseBtn = el('button', {
      type: 'button',
      class: 'icon-btn',
      text: '❚❚',
      title: 'Pause (Esc)',
      'aria-label': 'Pause game',
      onclick: onPause,
    });
    this.badge = el('span', { class: 'badge' });
    this.summaryText = el('span', { class: 'summary-text' });
    this.controlsHint = el('p', {
      class: 'controls-hint',
      text: 'Drag to orbit · right‑drag or shift‑drag to pan · wheel or pinch to zoom · arrows pan · R resets the view · T top‑down',
    });
    hudEl.append(
      this.statusRow,
      this.mpBanner,
      this.seats,
      el(
        'div',
        { class: 'buttons' },
        this.undoBtn,
        this.swapBtn,
        this.passBtn,
        this.newBtn,
        el('button', { type: 'button', text: 'Copy link', onclick: onCopy }),
        el('button', {
          type: 'button',
          class: 'icon-btn',
          text: '⌖',
          title: 'Reset camera (R)',
          'aria-label': 'Reset camera',
          onclick: onResetView,
        }),
        this.pauseBtn,
        el('button', {
          type: 'button',
          class: 'primary',
          text: '⚙ Settings',
          title: 'Settings (S)',
          onclick: onSettings,
        }),
        el('button', {
          type: 'button',
          class: 'icon-btn',
          text: '?',
          title: 'Help & shortcuts (?)',
          'aria-label': 'Help and keyboard shortcuts',
          onclick: onHelp,
        })
      ),
      this.controlsHint,
      el('div', { class: 'summary' }, this.summaryText, this.badge)
    );
  }

  setTheme(theme) {
    this.theme = theme;
  }
  setDifficulty(diffCfg) {
    this.difficulty = diffCfg;
    if (this.difficultyBadge && diffCfg) {
      this.difficultyBadge.textContent = diffCfg.shortLabel;
      this.difficultyBadge.title = `${diffCfg.label} — ${diffCfg.summary}`;
    }
  }
  setClock(clock) {
    this.clock = clock;
  }
  setThinking(seat) {
    this.thinking = seat;
  }
  setMultiplayerState(mpState, canActOnline = true) {
    this.mpState = mpState;
    this.canActOnline = canActOnline;
  }

  update(game, config, board, tiling) {
    const pal = this.theme.players;
    const bots = config.bots ?? [];
    const go = game.rules === 'go';
    const score = go ? game.go.score() : null;
    const mp = this.mpState;
    this._lastPhase = game.phase;
    this.clockEls = [];

    const allowUndo = this.difficulty ? this.difficulty.allowUndo !== false : true;
    const showDistanceMeter = this.difficulty ? this.difficulty.showDistanceMeter !== false : true;
    const formatBotTag = (botLevel) => {
      if (botLevel === 'auto' && this.difficulty) return `${this.difficulty.shortLabel} bot`;
      return `${botLevel} bot`;
    };

    const seatLabel = (seat) => {
      if (mp && mp.seats?.[seat]) {
        const p = mp.seats[seat];
        return p.name + (seat === mp.mySeat ? ' (You)' : '');
      }
      return mp ? `Waiting (Seat ${seat + 1})` : `Player ${seat + 1}`;
    };

    this.seats.replaceChildren(
      ...Array.from({ length: game.players }, (_, seat) => {
        const colour = game.colourOf(seat);
        const active = game.phase === 'playing' && game.turn === colour;
        const bot = bots[seat] ?? 'human';
        const mpPlayer = mp?.seats?.[seat] || null;
        const clockEl = this.clock ? el('span', { class: 'clock' }) : null;
        if (clockEl) this.clockEls[seat] = clockEl;
        let meter = '';
        if (go) {
          meter = `${score.area[colour]} pts (${score.stones[colour]} + ${score.territory[colour]})`;
        } else if (showDistanceMeter) {
          const d = connectionDistance(board, game.owner, colour);
          meter = Number.isFinite(d) ? `${d} to connect` : 'cut off';
        }
        return el(
          'div',
          { class: 'seat' + (active ? ' active' : '') },
          el('span', {
            class: 'swatch',
            style: `background:var(--color-player-${colour}, ${pal[colour]})`,
          }),
          el(
            'span',
            {},
            mp ? el('span', { class: 'mp-dot ' + (mpPlayer?.connected ? 'on' : 'off') }) : null,
            el('span', { text: seatLabel(seat) }),
            !mp && bot !== 'human' ? el('span', { class: 'bot', text: formatBotTag(bot) }) : null
          ),
          clockEl,
          el('span', { class: 'meter', text: meter })
        );
      })
    );
    const seatName = (colour) => {
      const seat = game.seatOf(colour);
      return mp?.seats?.[seat]?.name || `Player ${seat + 1}`;
    };
    if (game.phase === 'won') {
      if (go) {
        const margin =
          score.area[game.winner] -
          Math.max(...Array.from(score.area).filter((_, p) => p !== game.winner));
        this.status.textContent = `${seatName(game.winner)} wins by ${margin} point${margin === 1 ? '' : 's'}!`;
      } else {
        this.status.textContent = `${seatName(game.winner)} wins in ${game.claims} moves!`;
      }
    } else if (game.phase === 'timeout') {
      this.status.textContent = `${seatName(game.winner)} wins on time!`;
    } else if (game.phase === 'draw') {
      this.status.textContent = go ? 'Everyone passed — scores tied.' : 'Board full — draw.';
    } else if (this.thinking >= 0) {
      this.status.textContent = `Player ${this.thinking + 1} (${formatBotTag(bots[this.thinking])}) is thinking…`;
    } else if (mp?.waitingForOpponent) {
      this.status.textContent = 'Waiting for opponent to join…';
    } else {
      const passes = go ? game.go.passes : 0;
      const yourTag = mp && game.seatOf(game.turn) === mp.mySeat ? ' (Your turn)' : '';
      this.status.textContent =
        `${seatName(game.turn)} to move${yourTag} (move ${game.plies + 1})` +
        (passes ? ` · ${passes} pass${passes > 1 ? 'es' : ''} in a row` : '');
    }

    const humanTurn = mp
      ? this.canActOnline
      : (bots[game.seatOf(game.turn)] ?? 'human') === 'human';
    this.undoBtn.hidden = Boolean(mp);
    this.undoBtn.disabled = !allowUndo;
    this.undoBtn.title = allowUndo ? 'Undo (U / Z)' : 'Undo is disabled on Insane difficulty';
    this.pauseBtn.hidden = Boolean(mp);
    if (mp) {
      this.newBtn.textContent = game.phase === 'playing' ? 'Forfeit' : 'Rematch';
      this.newBtn.title = game.phase === 'playing' ? 'Forfeit this match' : 'Request rematch';
    } else {
      this.newBtn.textContent = 'New game';
      this.newBtn.title = 'New game (N)';
    }
    this.swapBtn.hidden = !game.canSwap() || !humanTurn;
    this.passBtn.hidden = !game.canPass() || !humanTurn;
    this._renderMpBanner(game);

    this.classicBadge.hidden = !config.classic;
    this.controlsHint.textContent = config.classic
      ? 'Tap to claim · drag to pan · wheel or pinch to zoom · arrows pan · R resets view · Esc pause · ? help'
      : 'Drag to orbit · right‑drag or shift‑drag to pan · wheel or pinch to zoom · arrows pan · R resets view · T top‑down · ? help';

    const clean = board.clean;
    this.badge.textContent = config.classic
      ? 'classic 2D hex'
      : clean
        ? 'clean'
        : `pinched · deg ${board.maxDegree}`;
    this.badge.className =
      'badge ' + (config.classic ? 'classic-badge' : clean ? 'clean' : 'pinched');
    this.summaryText.textContent = config.classic
      ? `Classic 2D Hex · ${config.size}×${config.size}` +
        (config.variants.includes('pie') ? ' · pie' : '') +
        (config.time > 0 ? ` · ${(config.time / 60) | 0}+${config.increment}` : '')
      : `${tiling?.name ?? config.tiling} · ${OUTLINES[config.outline]?.label ?? config.outline} · size ${config.size}` +
        (config.goal !== 'opposite' ? ` · ${config.goal}` : '') +
        (config.variants.includes('pie') ? ' · pie' : '') +
        (config.time > 0 ? ` · ${(config.time / 60) | 0}+${config.increment}` : '');
    this.updateClocks();
  }

  _renderMpBanner(game) {
    const mp = this.mpState;
    if (!mp) {
      this.mpBanner.hidden = true;
      this.mpBanner.innerHTML = '';
      return;
    }
    if (mp.waitingForOpponent) {
      this.mpBanner.hidden = false;
      const qr =
        mp.shareUrl && window.CognotikMultiplayer?.renderQrSvg
          ? window.CognotikMultiplayer.renderQrSvg(mp.shareUrl, 132)
          : '';
      this.mpBanner.innerHTML = `
        <div class="mp-msg">Invite a friend (no login needed)</div>
        ${qr ? `<div class="mp-qr">${qr}</div>` : ''}
        <div class="mp-actions"><button type="button" id="bridges-mp-copy">Copy Invite Link</button></div>
      `;
      this.mpBanner
        .querySelector('#bridges-mp-copy')
        ?.addEventListener('click', () => this.onCopyInvite?.());
      return;
    }
    if (game.phase !== 'playing') {
      this.mpBanner.hidden = false;
      this.mpBanner.innerHTML = `
        <div class="mp-msg">${mp.rematchVotedByMe ? 'Waiting for opponent rematch…' : 'Play another round?'}</div>
        <div class="mp-actions">
          <button type="button" id="bridges-mp-rematch" ${mp.rematchVotedByMe ? 'disabled' : ''}>
            ${mp.rematchVotedByMe ? 'Rematch Requested' : 'Rematch (Swap Seats)'}
          </button>
        </div>
      `;
      this.mpBanner
        .querySelector('#bridges-mp-rematch')
        ?.addEventListener('click', () => this.onRematch?.());
      return;
    }
    if (mp.opponentOffline) {
      this.mpBanner.hidden = false;
      this.mpBanner.innerHTML = `<div class="mp-msg">${mp.opponentName || 'Opponent'} reconnecting…</div>`;
      return;
    }
    this.mpBanner.hidden = true;
    this.mpBanner.innerHTML = '';
  }

  /** Cheap per-tick refresh of the clock readouts only. */
  updateClocks() {
    if (!this.clock) return;
    this.clockEls.forEach((c, seat) => {
      if (!c) return;
      const r = this.clock.remainingOf(seat);
      c.textContent = formatClock(r);
      c.classList.toggle('low', r < 10);
    });
  }

  toast(msg) {
    const t = el('div', { class: 'toast', text: msg });
    this.toastEl.append(t);
    setTimeout(() => t.remove(), 3200);
  }
}
