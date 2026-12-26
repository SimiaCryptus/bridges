import {
  DEFAULTS,
  DISPLAY_DEFAULTS,
  SWAP,
  PASS,
  normalize,
  fromHash,
  toHash,
  normalizeDisplay,
} from './config.js';
import { tilings, tilingIds, tilingList } from './tilings/registry.js';
import { generateBoard } from './tilings/Tiling.js';
import { Game } from './engine/Game.js';
import { Clock } from './engine/Clock.js';
import { Renderer } from './render/Renderer.js';
import { THEMES, THEME_LIST, THEME_IDS, applyTheme } from './render/Themes.js';
import { createThemeSync } from './render/themeSync.js';
import { HUD } from './ui/HUD.js';
import { Settings } from './ui/Settings.js';
import { WelcomeOverlay, HelpDialog, PauseDialog } from './ui/Modals.js';
import { recordResult } from './ui/stats.js';
import { Bot } from './ai/Bot.js';
import { initMultiplayer } from './net/multiplayer.js';
import { createDifficultySync, DEFAULT_DIFFICULTY } from './difficultySync.js';
import { getDifficultyConfig } from './difficultyConfig.js';

const themeIds = THEME_IDS;
const DISPLAY_KEY = 'bridges.display';

// Display settings (non-theme) are per device (localStorage); game config is per game (URL).
function loadDisplay() {
  let stored = {};
  try {
    stored = JSON.parse(localStorage.getItem(DISPLAY_KEY) || '{}');
  } catch {
    /* ignore */
  }
  return normalizeDisplay(stored, themeIds);
}
function saveDisplay(d) {
  try {
    const { borders, links, animations } = d;
    localStorage.setItem(DISPLAY_KEY, JSON.stringify({ borders, links, animations }));
  } catch {
    /* private mode etc. */
  }
}

let display = loadDisplay();

/* eslint-disable prefer-const */
let renderer, hud, settings, welcome, help, pauseDialog;

let config, board, game, mp, difficultySync;
/* eslint-enable prefer-const */
let paused = false;
let gameStartedAt = 0;
let difficultyCfg = getDifficultyConfig(DEFAULT_DIFFICULTY);
let pendingDifficultySize = null;

const themeSync = createThemeSync({
  gameId: 'bridges',
  themes: THEME_LIST,
  legacyStorageKeys: [DISPLAY_KEY],
  onApply: (themeId) => {
    display = { ...display, theme: themeId };
    applyTheme(themeId);
    document.documentElement.style.colorScheme = '';
    if (renderer) renderer.setDisplay(display, game);
    if (hud) {
      hud.setTheme(THEMES[themeId]);
      if (game) hud.update(game, config, board, tilings[config.tiling]);
    }
    if (settings) settings.setDisplay(display);
  },
});

const canvas = document.getElementById('gl');
try {
  renderer = new Renderer(canvas, display);
} catch (err) {
  document.body.insertAdjacentHTML(
    'beforeend',
    '<p class="nojs">WebGL is unavailable in this browser.</p>'
  );
  throw err;
}

renderer.onContextLost = () => {
  if (!welcome?.isOpen && !paused) pauseGame();
  hud?.toast('Graphics context paused — waiting to restore…');
};
renderer.onContextRestored = () => {
  if (board) {
    renderer.setBoard(board, false, !!config?.classic);
    if (game) renderer.sync(game);
  }
  hud?.toast('Graphics context restored');
};

let clock = null,
  clockTimer = 0;
const bot = new Bot();
let thinkToken = 0; // bumped whenever the position changes; stale bot replies are dropped
let undoing = false;

const isBot = (seat) => (config?.bots?.[seat] ?? 'human') !== 'human';
const isBotTurn = () => game.phase === 'playing' && isBot(game.seatOf(game.turn));
const isInteractive = () => !paused && !welcome?.isOpen && !settings?.isOpen && !help?.isOpen;

function syncUrl() {
  const url = new URL(location.href);
  if (config.classic) {
    url.searchParams.set('classic', '1');
  } else {
    url.searchParams.delete('classic');
    if (url.searchParams.get('mode') === 'classic') url.searchParams.delete('mode');
  }
  const diffId = difficultySync ? difficultySync.get() : DEFAULT_DIFFICULTY;
  if (diffId && diffId !== DEFAULT_DIFFICULTY) {
    url.searchParams.set('difficulty', diffId);
  } else {
    url.searchParams.delete('difficulty');
    url.searchParams.delete('diff');
  }
  // In online rooms, omit move list from hash so URLs stay clean & ?room= stays intact
  url.hash = toHash(config, mp?.isActive() ? [] : game.moves);
  history.replaceState(null, '', url.pathname + url.search + url.hash);
}

function startNewGame() {
  const nextCfg =
    pendingDifficultySize != null
      ? normalize({ ...config, size: pendingDifficultySize }, tilingIds)
      : config;
  pendingDifficultySize = null;
  start(nextCfg, []);
}

function pauseSummary() {
  if (!config) return '';
  const mode = config.classic
    ? 'Classic 2D Hex'
    : `Signature · ${tilings[config.tiling]?.name ?? config.tiling}`;
  return `${mode} · ${config.size}×${config.size}`;
}

function pauseGame() {
  if (paused || welcome?.isOpen) return;
  paused = true;
  ++thinkToken;
  hud?.setThinking(-1);
  if (clock) clock.stop();
  renderer.rig.enabled = false;
  pauseDialog?.open(pauseSummary());
}

function resumeGame() {
  if (!paused) return;
  paused = false;
  pauseDialog?.close();
  renderer.rig.enabled = !welcome?.isOpen;
  syncClock();
  scheduleBot();
}

hud = new HUD({
  hudEl: document.getElementById('hud'),
  toastEl: document.getElementById('toasts'),
  theme: THEMES[display.theme],
  onUndo: () => {
    if (!mp?.isActive()) undoMove();
  },
  onSwap: () => {
    if (!game.canSwap() || isBotTurn()) return;
    if (mp?.isActive()) {
      if (mp.canActLocal()) mp.submitMove(SWAP);
    } else {
      game.swap();
    }
  },
  onPass: () => {
    if (!game.canPass() || isBotTurn()) return;
    if (mp?.isActive()) {
      if (mp.canActLocal()) mp.submitMove(PASS);
    } else {
      game.pass();
    }
  },
  onNew: () => {
    if (!mp?.isActive()) startNewGame();
  },
  onForfeit: () => {
    if (mp?.isActive() && window.confirm('Forfeit this online match?')) mp.forfeit();
  },
  onRematch: () => mp?.voteRematch(),
  onCopyInvite: () => mp?.copyInviteLink(),
  onCopy: () => navigator.clipboard?.writeText(location.href).then(() => hud.toast('Link copied')),
  onSettings: () => settings.open(),
  onPause: () => {
    if (!mp?.isActive()) paused ? resumeGame() : pauseGame();
  },
  onHelp: () => help.toggle(),
  onResetView: () => renderer.resetView(),
});

settings = new Settings({
  dialogEl: document.getElementById('settings'),
  tilings: tilingList,
  themes: THEME_LIST,
  onConfig: (partial) => {
    const next = normalize({ ...config, ...partial }, tilingIds);
    // When turning Classic Mode off, restore default Signature tiling if still on hex+strict
    if (
      !partial.classic &&
      config.classic &&
      partial.tiling === 'hex' &&
      partial.crossingMode === 'strict'
    ) {
      next.tiling = DEFAULTS.tiling;
      next.crossingMode = DEFAULTS.crossingMode;
    }
    start(next, []);
  },
  onDisplay: (partial) => {
    const next = normalizeDisplay({ ...display, ...partial }, themeIds);
    if (next.theme !== display.theme) {
      display = { ...next, theme: display.theme };
      saveDisplay(display);
      themeSync.select(next.theme);
    } else {
      applyDisplay(next);
    }
  },
  onDifficultyChange: (nextId) => {
    difficultySync?.set(nextId);
  },
  onReset: () => {
    const resetDisp = normalizeDisplay({ ...DISPLAY_DEFAULTS, theme: display.theme }, themeIds);
    applyDisplay(resetDisp);
    if (difficultySync && difficultySync.get() !== DEFAULT_DIFFICULTY) {
      difficultySync.set(DEFAULT_DIFFICULTY);
    }
    start(normalize({ ...DEFAULTS }, tilingIds), []);
    hud.toast('Settings reset to defaults');
  },
});
settings.setDisplay(display);

help = new HelpDialog(document.getElementById('help'));

pauseDialog = new PauseDialog({
  dialogEl: document.getElementById('pause'),
  onResume: () => resumeGame(),
  onNew: () => {
    paused = false;
    renderer.rig.enabled = true;
    startNewGame();
  },
  onSettings: () => {
    paused = false;
    renderer.rig.enabled = true;
    settings.open();
  },
  onMainMenu: () => {
    paused = false;
    ++thinkToken;
    if (clock) clock.stop();
    renderer.rig.enabled = false;
    welcome.syncFromConfig(config);
    welcome.show();
  },
});

welcome = new WelcomeOverlay({
  overlayEl: document.getElementById('welcome-overlay'),
  onDifficultyChange: (nextId) => {
    difficultySync?.set(nextId);
  },
  onModeChange: (sel) => {
    const partial = {
      ...config,
      classic: sel.classic,
      size: sel.size,
      bots: sel.bots,
    };
    if (!sel.classic && config.classic) {
      partial.tiling = DEFAULTS.tiling;
      partial.crossingMode = DEFAULTS.crossingMode;
    }
    start(normalize(partial, tilingIds), []);
  },
  onPlay: (sel) => {
    const partial = {
      ...config,
      classic: sel.classic,
      size: sel.size,
      bots: sel.bots,
    };
    if (!sel.classic && config.classic) {
      partial.tiling = DEFAULTS.tiling;
      partial.crossingMode = DEFAULTS.crossingMode;
    }
    welcome.hide();
    paused = false;
    renderer.rig.enabled = true;
    start(normalize(partial, tilingIds), []);
  },
  onSettings: () => settings.open(),
  onHelp: () => help.open(),
});

function refresh() {
  hud.update(game, config, board, tilings[config.tiling]);
  syncUrl();
}

function applyDisplay(d) {
  display = d;
  saveDisplay(d);
  renderer.setDisplay(d, game);
  settings.setDisplay(d);
  if (game) hud.update(game, config, board, tilings[config.tiling]);
}

// ---- clocks -------------------------------------------------------------
function setupClock() {
  clearInterval(clockTimer);
  clock = null;
  if (config.time > 0) {
    clock = new Clock(config.players, config.time, config.increment);
    clockTimer = setInterval(tickClock, 100);
  }
  hud.setClock(clock);
}
function tickClock() {
  if (!clock || paused || welcome?.isOpen || game.phase !== 'playing') return;
  const flagged = clock.tick();
  if (flagged >= 0) game.timeout(game.colourOf(flagged));
  else hud.updateClocks();
}
/** After undo / replay: run whoever is on move now (only once the clock has started). */
function syncClock() {
  if (!clock || clock.active < 0 || clock.flagged >= 0) return;
  if (paused || welcome?.isOpen) {
    clock.stop();
    return;
  }
  if (game.phase === 'playing') clock.switchTo(game.seatOf(game.turn));
  else clock.stop();
}

// ---- bots ---------------------------------------------------------------
function scheduleBot() {
  const token = ++thinkToken;
  hud.setThinking(-1);
  if (undoing || paused || welcome?.isOpen || game.phase !== 'playing') return;
  const seat = game.seatOf(game.turn);
  if (!isBot(seat)) return;
  hud.setThinking(seat);
  hud.update(game, config, board, tilings[config.tiling]);
  const started = performance.now();
  bot
    .choose(
      game,
      config,
      config.bots[seat],
      difficultySync ? difficultySync.get() : DEFAULT_DIFFICULTY
    )
    .then((move) => {
      if (token !== thinkToken || paused || welcome?.isOpen || game.phase !== 'playing') return;
      const wait = Math.max(0, 350 - (performance.now() - started)); // a beat, so replies feel deliberate
      setTimeout(() => {
        if (token !== thinkToken || paused || welcome?.isOpen || game.phase !== 'playing') return;
        hud.setThinking(-1);
        if (move === SWAP && game.canSwap()) game.swap();
        else if (move === PASS && game.canPass()) game.pass();
        else if (Number.isInteger(move) && move >= 0 && game.isLegal(move)) game.play(move);
        else {
          const legal = game.legalCells();
          if (legal.length) game.play(legal[0]);
          else if (game.canPass()) game.pass();
        }
      }, wait);
    })
    .catch((err) => {
      console.error(err);
      hud.setThinking(-1);
      hud.toast(`Bot failed: ${err.message}`);
    });
}

function undoMove() {
  if (!difficultyCfg.allowUndo) {
    hud.toast('Undo is disabled on Insane difficulty');
    return;
  }
  if (!game.moves.length) return;
  undoing = true;
  try {
    game.undo();
    // step back over bot replies so a human is on move again
    const humans = config.bots.some((b) => b === 'human');
    let guard = 0;
    while (
      humans &&
      game.moves.length &&
      game.phase === 'playing' &&
      isBotTurn() &&
      guard++ < config.players
    )
      game.undo();
  } finally {
    undoing = false;
  }
  scheduleBot();
}

// ---- game lifecycle -----------------------------------------------------
function start(cfg, moves) {
  let b;
  try {
    b = generateBoard(tilings[cfg.tiling], cfg);
  } catch (err) {
    console.error(err);
    hud.toast(`Board failed (${err.message}) — falling back to Hex`);
    cfg = normalize({ ...DEFAULTS, tiling: 'hex' }, tilingIds);
    b = generateBoard(tilings[cfg.tiling], cfg);
    moves = [];
  }
  config = cfg;
  board = b;
  gameStartedAt = Date.now();
  game = new Game(board, config);
  game.on('move', (res) => {
    if (!res.swap && !res.pass) renderer.applyMove(game, res);
    if (clock && clock.flagged < 0) {
      if (game.phase !== 'playing') clock.stop();
      else clock.switchTo(game.seatOf(game.turn), res.swap ? -1 : game.seatOf(res.player));
    }
    refresh();
    scheduleBot();
  });
  game.on('sync', () => {
    renderer.sync(game);
    syncClock();
    refresh();
    scheduleBot();
  });
  game.on('end', ({ phase, winner }) => {
    const winSeat = winner >= 0 ? game.seatOf(winner) : -1;
    const name = winSeat >= 0 ? `Player ${winSeat + 1}` : '';
    const go = game.rules === 'go';
    if (winSeat >= 0) {
      const wonByHuman = !isBot(winSeat);
      recordResult({
        classic: !!config.classic,
        wonByHuman,
        moves: game.claims,
      });
      welcome?.refreshStats();
    } else if (phase === 'draw') {
      recordResult({ classic: !!config.classic, wonByHuman: false, moves: game.claims });
      welcome?.refreshStats();
    }
    hud.toast(
      phase === 'timeout'
        ? `${name} wins on time!`
        : phase === 'draw'
          ? go
            ? 'Draw — scores tied'
            : 'Draw — board full'
          : go
            ? `${name} wins on points!`
            : `${name} connected!`
    );
  });
  settings.setConfig(config);
  settings.setBoard(board, config);
  welcome?.syncFromConfig(config);
  renderer.setBoard(board, true, !!config.classic);
  setupClock();
  game.replay(moves); // emits sync
}

renderer.onPick = (id) => {
  if (!isInteractive()) return;
  if (id < 0 || !game.isLegal(id) || isBotTurn()) return;
  if (mp?.isActive()) {
    if (mp.canActLocal()) mp.submitMove(id);
  } else {
    game.play(id);
  }
};

// ---- keyboard & visibility ----------------------------------------------
function isInputFocused(target) {
  if (!target) return false;
  const tag = target.tagName;
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || target.isContentEditable;
}

window.addEventListener('keydown', (e) => {
  // Always allow Escape to close modals or toggle pause
  if (e.key === 'Escape') {
    if (help?.isOpen) {
      e.preventDefault();
      help.close();
      return;
    }
    if (settings?.isOpen) {
      e.preventDefault();
      settings.close();
      return;
    }
    if (pauseDialog?.isOpen) {
      e.preventDefault();
      resumeGame();
      return;
    }
    if (isInputFocused(e.target)) {
      e.target.blur();
      return;
    }
    if (!welcome?.isOpen) {
      e.preventDefault();
      pauseGame();
    }
    return;
  }

  if (isInputFocused(e.target)) return;

  // Support Ctrl+Z / Cmd+Z for Undo without swallowing other browser shortcuts
  if ((e.ctrlKey || e.metaKey) && !e.altKey && e.key.toLowerCase() === 'z') {
    if (isInteractive()) {
      e.preventDefault();
      undoMove();
    }
    return;
  }

  // Never swallow browser shortcuts (Ctrl/Cmd/Alt)
  if (e.ctrlKey || e.metaKey || e.altKey) return;

  if (e.key === '?' || e.key === 'F1') {
    e.preventDefault();
    help.toggle();
    return;
  }

  if (welcome?.isOpen) {
    if ((e.key === 'Enter' || e.key === ' ') && !settings.isOpen && !help.isOpen) {
      if (document.activeElement?.tagName !== 'BUTTON') {
        e.preventDefault();
        welcome.playBtn?.click();
      }
    }
    return;
  }

  if (settings.isOpen || help.isOpen || pauseDialog.isOpen) return;

  const k = e.key.toLowerCase();
  if (k === 'u' || k === 'z') {
    if (!mp?.isActive()) undoMove();
  } else if (k === 'n') {
    if (!mp?.isActive()) startNewGame();
  } else if (k === 'p') {
    if (game.canPass() && !isBotTurn()) {
      if (mp?.isActive()) {
        if (mp.canActLocal()) mp.submitMove(PASS);
      } else {
        game.pass();
      }
    } else if (!mp?.isActive()) {
      pauseGame();
    }
  } else if (k === 's') settings.open();
});

document.addEventListener('visibilitychange', () => {
  if (mp?.isActive()) return;
  if (document.hidden && !paused && !welcome?.isOpen && game?.phase === 'playing') {
    if (clock || game.moves.length > 0) {
      pauseGame();
    }
  }
});

// ---- difficulty sync ----------------------------------------------------
function applyGameDifficulty(cfg, info, source) {
  difficultyCfg = cfg;
  hud?.setDifficulty(cfg);
  settings?.setDifficulty(cfg);
  welcome?.setDifficulty(cfg);

  if (!game || !config) return;

  if (mp?.isActive()) {
    refresh();
    return;
  }

  const sizeChanged = config.size !== cfg.boardSize;
  const isIdle = welcome?.isOpen || game.moves.length === 0;
  if (source === 'game' || isIdle) {
    pendingDifficultySize = null;
    if (sizeChanged) {
      start(normalize({ ...config, size: cfg.boardSize }, tilingIds), []);
    } else {
      refresh();
    }
  } else {
    refresh();
    if (sizeChanged) {
      pendingDifficultySize = cfg.boardSize;
      hud.toast(
        `Difficulty set to ${info.label} — ${cfg.boardSize}×${cfg.boardSize} board applies on next game`
      );
    } else {
      pendingDifficultySize = null;
      hud.toast(`Difficulty set to ${info.label}`);
    }
  }
}

difficultySync = createDifficultySync({
  onApply: (info, { source }) => {
    applyGameDifficulty(getDifficultyConfig(info.id), info, source);
  },
});
settings.populateDifficulty((sel) => difficultySync.populateSelect(sel));
welcome.populateDifficulty((sel) => difficultySync.populateSelect(sel));
settings.setDifficulty(difficultyCfg);
welcome.setDifficulty(difficultyCfg);
hud.setDifficulty(difficultyCfg);

// ---- boot from URL query + hash -----------------------------------------
const searchParams = new URLSearchParams(location.search);
const hashParams = new URLSearchParams((location.hash || '').replace(/^#/, ''));
const { config: hashCfg, moves: m0 } = fromHash(location.hash, tilingIds);
const urlClassic =
  searchParams.get('classic') === '1' ||
  searchParams.get('classic') === 'true' ||
  searchParams.get('mode') === 'classic';
const urlSize = searchParams.get('size');
const initialPartial = { ...hashCfg };
if (urlClassic) initialPartial.classic = true;
if (urlSize) {
  initialPartial.size = urlSize;
} else if (!hashParams.has('s') && m0.length === 0) {
  initialPartial.size = difficultyCfg.boardSize;
}
const c0 = normalize(initialPartial, tilingIds);

const autostart =
  searchParams.get('autostart') === '1' ||
  searchParams.get('autostart') === 'true' ||
  searchParams.has('room') ||
  m0.length > 0;

if (!autostart) {
  welcome.show();
  renderer.rig.enabled = false;
} else {
  welcome.hide();
}

start(c0, m0);

mp = initMultiplayer({
  getConfig: () => config,
  getGame: () => game,
  getClock: () => clock,
  normalizeConfig: (partial) => normalize(partial, tilingIds),
  startOnlineBoard: (cfg) => {
    welcome.hide();
    paused = false;
    renderer.rig.enabled = true;
    start(cfg, []);
  },
  toast: (msg) => hud.toast(msg),
  onMpUiUpdate: (mpState) => {
    hud.setMultiplayerState(mpState, mp ? mp.canActLocal() : true);
    if (game && board && config) hud.update(game, config, board, tilings[config.tiling]);
  },
});

// Minimal read-only handle for E2E tests and automated demos.
Object.defineProperty(window, '__bridges', {
  get: () => ({
    renderer,
    board,
    game,
    config,
    display,
    hud,
    settings,
    welcome,
    help,
    pauseDialog,
    mp,
    difficultySync,
    difficulty: difficultyCfg,
  }),
  configurable: true,
});

// Standardized read-only playtest observation adapter (visible board, arcs & cells only; no AI internals)
window.__cognotikPlaytest = Object.freeze({
  version: 1,
  gameId: 'bridges',
  getConfig() {
    const diffId = difficultySync ? difficultySync.get() : DEFAULT_DIFFICULTY;
    const params = new URLSearchParams();
    if (diffId && diffId !== DEFAULT_DIFFICULTY) params.set('difficulty', diffId);
    if (config?.classic) params.set('classic', '1');
    const seed = new URLSearchParams(window.location.search).get('seed');
    if (seed) params.set('seed', seed);
    const qs = params.toString();
    return {
      difficultyId: diffId,
      levelOrMode: config ? `${config.tiling}-${config.size}x${config.size}` : 'hex',
      seed: seed || undefined,
      params: {
        boardSize: difficultyCfg.boardSize,
        botStrategy: difficultyCfg.botStrategy,
        botBudgetMs: difficultyCfg.botBudgetMs,
        botNoise: difficultyCfg.botNoise,
        botBlunderRate: difficultyCfg.botBlunderRate,
        allowUndo: difficultyCfg.allowUndo,
        showDistanceMeter: difficultyCfg.showDistanceMeter,
      },
      shareUrl: qs ? `../../index.html?${qs}` : '../../index.html',
    };
  },
  getPhase() {
    if (welcome?.isOpen) return 'title';
    if (paused) return 'paused';
    if (!game) return 'title';
    if (game.phase === 'won') {
      return game.seatOf(game.winner) === 0 ? 'won' : 'lost';
    }
    if (game.phase === 'draw' || game.phase === 'timeout') return 'lost';
    return 'playing';
  },
  getMetrics() {
    const myColour = game ? game.colourOf(0) : 0;
    let myClaims = 0;
    if (game && game.owner) {
      for (let i = 0; i < game.owner.length; i += 1) {
        if (game.owner[i] === myColour) myClaims += 1;
      }
    }
    const won = game && game.phase === 'won' && game.seatOf(game.winner) === 0;
    const boardSize = config?.size ?? 11;
    return {
      score: won ? Math.max(200, 1000 - (game?.plies ?? 0) * 15) : myClaims * 30,
      elapsedMs: gameStartedAt > 0 ? Math.max(0, Date.now() - gameStartedAt) : 0,
      moves: myClaims,
      progress: won ? 1 : Math.min(0.95, myClaims / Math.max(1, boardSize)),
      mistakes: 0,
      custom: {
        plies: game?.plies ?? 0,
        claims: game?.claims ?? 0,
        bridges: game?.bridges?.length ?? 0,
        boardSize,
      },
    };
  },
  getVisibleState() {
    if (!board || !game || !renderer?.camera || !renderer?.boardMesh) {
      return { ready: false, isMyTurn: false, cells: [], arcs: [] };
    }
    const camera = renderer.camera;
    camera.updateMatrixWorld(true);
    const rect = renderer.canvas.getBoundingClientRect();
    const hudRect = document.getElementById('hud')?.getBoundingClientRect() ?? null;
    const h = renderer.boardMesh.height ?? 0.16;
    const tmp = camera.position.clone();
    const cells = board.cells.map((c) => {
      let screen = null;
      if (game.isLegal(c.id)) {
        tmp.set(c.centroid[0], h, -c.centroid[1]).project(camera);
        if (tmp.z >= -1 && tmp.z <= 1) {
          const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
          const sy = rect.top + ((-tmp.y + 1) / 2) * rect.height;
          const inBounds = sx >= 24 && sx <= rect.width - 24 && sy >= 24 && sy <= rect.height - 24;
          const inHud =
            hudRect &&
            sx >= hudRect.left - 8 &&
            sx <= hudRect.right + 8 &&
            sy >= hudRect.top - 8 &&
            sy <= hudRect.bottom + 8;
          if (inBounds && !inHud && renderer.pick(sx, sy) === c.id) {
            screen = { x: Math.round(sx), y: Math.round(sy) };
          }
        }
      }
      return {
        id: c.id,
        owner: game.owner[c.id],
        legal: game.isLegal(c.id),
        neighbors: Array.from(c.neighbors),
        screen,
      };
    });
    return {
      ready: true,
      isMyTurn: game.phase === 'playing' && !isBotTurn() && isInteractive(),
      myColour: game.colourOf(0),
      oppColour: game.colourOf(1),
      plies: game.plies,
      arcs: board.arcs.map((a) => ({ owner: a.owner, cells: Array.from(a.cells) })),
      cells,
    };
  },
});

// ---- WebXR (Lazy-loaded via CognotikXR) ----------------------------------
let xrSession = null;

async function enterBridgesXR(ctx = {}) {
  const { CognotikXR } = await import('cognotik-xr');
  if (welcome && typeof welcome.hide === 'function') {
    welcome.hide();
    paused = false;
  }
  renderer.xrActive = true;
  renderer.rig.enabled = false;
  const savedTableVis = renderer.table.visible;
  renderer.table.visible = false;

  xrSession = await CognotikXR.start({
    renderer: renderer.gl,
    scene: renderer.scene,
    camera: renderer.camera,
    contentRoot: renderer.boardGroup,
    tabletopSizeMeters: 0.82,
    simulator: Boolean(ctx.simulator),
    onHover: (raycaster) => {
      renderer.setHover(renderer.pickRay(raycaster));
    },
    onSelect: (raycaster) => {
      const id = renderer.pickRay(raycaster);
      if (id >= 0 && typeof renderer.onPick === 'function') {
        renderer.onPick(id);
      }
    },
    hud: {
      controls: [{ id: 'new', label: 'New Board', onClick: () => start(config, []) }],
    },
    onSessionEnd: () => {
      renderer.xrActive = false;
      renderer.xrUpdater = null;
      renderer.rig.enabled = true;
      renderer.table.visible = savedTableVis;
      xrSession = null;
    },
  });
  renderer.xrUpdater = (dt) => {
    if (xrSession) xrSession.update(dt);
  };
  return xrSession;
}

if (window.CognotikGameBar && typeof window.CognotikGameBar.registerXR === 'function') {
  window.CognotikGameBar.registerXR({
    enter: enterBridgesXR,
    exit: () => xrSession && xrSession.end(),
  });
}
document.addEventListener('cognotik:xrrequest', (ev) => {
  enterBridgesXR((ev && ev.detail) || {}).catch((err) => console.warn('[bridges XR]', err));
});
