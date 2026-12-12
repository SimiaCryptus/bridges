import { SWAP } from '../config.js';
import { getDifficultyConfig } from '../difficultyConfig.js';
import { Evaluator } from './eval.js';
import { Position } from './Position.js';
import { chooseGoMove } from './go.js';

/**
 * Move selection across the 11-level difficulty scale (plus legacy easy/medium/hard aliases).
 * Pure; runs in a Worker or in Node.
 *
 *  guided (G3–G6 / easy)   : plays on shortest path / blocks / wins with calibrated rates, else random.
 *  greedy (G7–G10 / medium): one-ply greedy on shortest-path evaluation with calibrated noise/inaccuracy.
 *  mc     (Hard–Insane)    : greedy shortlist, then flat Monte-Carlo playouts within the time budget.
 */
const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());
const MAX_CANDIDATES = 160;

export const rng = (seed) => {
  let s = seed >>> 0 || 1;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 2 ** 32;
  };
};
const pick = (list, rand) => list[Math.floor(rand() * list.length)];
const shuffle = (list, rand) => {
  const a = list.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};

/** Returns a cell id, `SWAP` (pie rule), or `null` when there is nothing to play. */
export function chooseMove(game, { level = 'grade-10', budgetMs, seed = 1 } = {}) {
  const diffCfg = getDifficultyConfig(level);
  const effectiveBudget = budgetMs !== undefined ? budgetMs : diffCfg.botBudgetMs;
  const rand = rng(seed);
  if (game.rules === 'go') {
    return game.phase === 'playing'
      ? chooseGoMove(game, { level: diffCfg.id, budgetMs: effectiveBudget, rand })
      : null;
  }
  const legal = game.legalCells();
  if (!legal.length) return null;
  const { board } = game;
  const me = game.turn;
  if (game.canSwap() && shouldSwap(board, game.moves[0], diffCfg.botSwapRadius)) return SWAP;

  const ev = new Evaluator(board, game.config.crossingMode, game.players);
  const owner = game.owner.slice();
  const mine = ev.pathInfo(owner, me);
  const threats = [];
  for (let p = 0; p < game.players; p++) if (p !== me) threats.push(ev.pathInfo(owner, p));

  if (diffCfg.botStrategy === 'guided') return guidedMove(legal, mine, threats, rand, diffCfg);

  // candidates: cells on anybody's shortest paths, plus their empty neighbours
  const cand = new Set();
  for (const info of [mine, ...threats]) {
    for (const c of info.cells) {
      cand.add(c);
      for (const nb of ev.adj[c]) if (owner[nb] === -1) cand.add(nb);
    }
  }
  let list = cand.size ? [...cand] : legal;
  if (list.length > MAX_CANDIDATES) list = shuffle(list, rand).slice(0, MAX_CANDIDATES);

  const scored = list.map((c) => {
    owner[c] = me;
    const s = ev.score(owner, me) + rand() * diffCfg.botNoise;
    owner[c] = -1;
    return { c, s };
  });
  scored.sort((a, b) => b.s - a.s);

  if (diffCfg.botStrategy === 'greedy') {
    if (
      scored[0].s < 1e5 &&
      diffCfg.botBlunderRate > 0 &&
      scored.length > 1 &&
      rand() < diffCfg.botBlunderRate
    ) {
      const topN = Math.min(scored.length, 4);
      return scored[1 + Math.floor(rand() * (topN - 1))].c;
    }
    return scored[0].c;
  }

  if (scored[0].s >= 1e5 || effectiveBudget <= 0) return scored[0].c;

  // mc (hard / very-hard / insane): flat Monte Carlo over the greedy shortlist, with greedy rank as a prior
  const K = Math.min(scored.length, diffCfg.botShortlist);
  const cands = scored.slice(0, K).map((x) => ({ ...x, w: 0, n: 0 }));
  const sMin = cands[K - 1].s,
    sMax = cands[0].s;
  const pos = new Position(game);
  const deadline = now() + effectiveBudget;
  const maxPlayouts = diffCfg.botMaxPlayouts || 40000;
  for (let i = 0; now() < deadline && i < maxPlayouts; i++) {
    const cand = cands[i % K];
    cand.w += pos.playout(cand.c, me, rand);
    cand.n++;
  }
  let best = cands[0],
    bestV = -Infinity;
  for (const cand of cands) {
    const prior = sMax > sMin ? (cand.s - sMin) / (sMax - sMin) : 0.5;
    const v = (cand.w + 2 * prior) / (cand.n + 2);
    if (v > bestV) {
      bestV = v;
      best = cand;
    }
  }
  return best.c;
}

function guidedMove(legal, mine, threats, rand, diffCfg) {
  if (mine.d === 1 && mine.cells.length && rand() < diffCfg.botWinRate) {
    return pick(mine.cells, rand);
  }
  const urgent = threats.filter((t) => t.d === 1).flatMap((t) => t.cells);
  if (urgent.length && rand() < diffCfg.botBlockRate) return pick(urgent, rand);
  if (mine.cells.length && rand() < diffCfg.botPathRate) return pick(mine.cells, rand);
  return pick(legal, rand);
}

/** Pie rule: a central opening is worth taking. */
function shouldSwap(board, first, swapRadius = 0.4) {
  const c = board.cells[first];
  if (!c) return false;
  const b = board.bbox;
  const R = Math.max(b.maxX - b.minX, b.maxY - b.minY) / 2;
  const r = Math.hypot(c.centroid[0] - board.center[0], c.centroid[1] - board.center[1]);
  return r < swapRadius * R;
}
