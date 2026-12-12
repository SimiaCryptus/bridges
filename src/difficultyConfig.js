/**
 * Bridges 11-level difficulty calibration (`grade-3` .. `grade-10` [Normal], `hard`, `very-hard`, `insane`).
 *
 * Pure ES module (no DOM, no three.js) so it runs identically in the main thread,
 * the AI Web Worker (`src/ai/bot.worker.js`), and Node unit tests.
 *
 * Anchor: `grade-10` (Normal) preserves the exact original Bridges defaults:
 *  - Board size: 11×11
 *  - Bot strategy: 1-ply greedy (`medium`), noise 0.5, budget 250ms, pie-swap radius 0.40
 *  - Aids: Undo enabled, live connection-distance meter visible
 */

import {
  DIFFICULTY_LEVELS,
  DEFAULT_DIFFICULTY,
  describeDifficulty,
  normalizeDifficulty,
} from './difficultySync.js';

/**
 * Explicit monotonic 11-level calibration table.
 *
 * Columns (as rank increases 3 → 13):
 *  - boardSize          : non-decreasing (5 → 11 [Normal] → 17)
 *  - botStrategy        : 'guided' (G3–G6) → 'greedy' (G7–G10) → 'mc' (Hard–Insane)
 *  - botBudgetMs        : non-decreasing (0 → 250 [Normal] → 3000)
 *  - botNoise           : non-increasing (2.5 → 0.5 [Normal] → 0.0)
 *  - botBlunderRate     : non-increasing (0.55 → 0.0 [Normal] → 0.0)
 *  - botPathRate        : non-decreasing (0.30 → 0.65 [G6 / legacy easy] → 1.0)
 *  - botBlockRate       : non-decreasing (0.40 → 0.85 [G6 / legacy easy] → 1.0)
 *  - botWinRate         : non-decreasing (0.60 → 0.90 [G6 / legacy easy] → 1.0)
 *  - botShortlist       : non-decreasing (4 → 12 [Normal] → 20)
 *  - botMaxPlayouts     : non-decreasing (0 → 0 [Normal] → 70000)
 *  - botSwapRadius      : non-decreasing (0.20 → 0.40 [Normal] → 0.55)
 *  - allowUndo          : true (G3–Very Hard), false (Insane)
 *  - showDistanceMeter  : true (G3–Hard), false (Very Hard–Insane)
 */
const CALIBRATION_TABLE = Object.freeze({
  'grade-3': Object.freeze({
    boardSize: 5,
    botStrategy: 'guided',
    botBudgetMs: 0,
    botNoise: 2.5,
    botBlunderRate: 0.55,
    botPathRate: 0.3,
    botBlockRate: 0.4,
    botWinRate: 0.6,
    botShortlist: 4,
    botMaxPlayouts: 0,
    botSwapRadius: 0.2,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '5×5 board · Gentle guided bot · All aids on',
  }),
  'grade-4': Object.freeze({
    boardSize: 6,
    botStrategy: 'guided',
    botBudgetMs: 0,
    botNoise: 2.0,
    botBlunderRate: 0.42,
    botPathRate: 0.42,
    botBlockRate: 0.55,
    botWinRate: 0.72,
    botShortlist: 5,
    botMaxPlayouts: 0,
    botSwapRadius: 0.25,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '6×6 board · Guided bot · All aids on',
  }),
  'grade-5': Object.freeze({
    boardSize: 7,
    botStrategy: 'guided',
    botBudgetMs: 0,
    botNoise: 1.6,
    botBlunderRate: 0.3,
    botPathRate: 0.54,
    botBlockRate: 0.7,
    botWinRate: 0.82,
    botShortlist: 6,
    botMaxPlayouts: 0,
    botSwapRadius: 0.28,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '7×7 board · Guided bot · All aids on',
  }),
  'grade-6': Object.freeze({
    boardSize: 7,
    botStrategy: 'guided',
    botBudgetMs: 0,
    botNoise: 1.2,
    botBlunderRate: 0.2,
    botPathRate: 0.65,
    botBlockRate: 0.85,
    botWinRate: 0.9,
    botShortlist: 7,
    botMaxPlayouts: 0,
    botSwapRadius: 0.32,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '7×7 board · Tactical guided bot · All aids on',
  }),
  'grade-7': Object.freeze({
    boardSize: 8,
    botStrategy: 'greedy',
    botBudgetMs: 80,
    botNoise: 1.0,
    botBlunderRate: 0.12,
    botPathRate: 0.8,
    botBlockRate: 0.92,
    botWinRate: 0.95,
    botShortlist: 8,
    botMaxPlayouts: 0,
    botSwapRadius: 0.35,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '8×8 board · Greedy pathfinding bot · All aids on',
  }),
  'grade-8': Object.freeze({
    boardSize: 9,
    botStrategy: 'greedy',
    botBudgetMs: 140,
    botNoise: 0.8,
    botBlunderRate: 0.06,
    botPathRate: 0.9,
    botBlockRate: 0.96,
    botWinRate: 0.98,
    botShortlist: 9,
    botMaxPlayouts: 0,
    botSwapRadius: 0.37,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '9×9 board · Sharp greedy bot · All aids on',
  }),
  'grade-9': Object.freeze({
    boardSize: 10,
    botStrategy: 'greedy',
    botBudgetMs: 200,
    botNoise: 0.65,
    botBlunderRate: 0.02,
    botPathRate: 0.95,
    botBlockRate: 0.99,
    botWinRate: 1.0,
    botShortlist: 10,
    botMaxPlayouts: 0,
    botSwapRadius: 0.39,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '10×10 board · Strong greedy bot · All aids on',
  }),
  'grade-10': Object.freeze({
    boardSize: 11,
    botStrategy: 'greedy',
    botBudgetMs: 250,
    botNoise: 0.5,
    botBlunderRate: 0.0,
    botPathRate: 1.0,
    botBlockRate: 1.0,
    botWinRate: 1.0,
    botShortlist: 12,
    botMaxPlayouts: 0,
    botSwapRadius: 0.4,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '11×11 board · Standard rules · Balanced bot',
  }),
  hard: Object.freeze({
    boardSize: 13,
    botStrategy: 'mc',
    botBudgetMs: 900,
    botNoise: 0.25,
    botBlunderRate: 0.0,
    botPathRate: 1.0,
    botBlockRate: 1.0,
    botWinRate: 1.0,
    botShortlist: 12,
    botMaxPlayouts: 25000,
    botSwapRadius: 0.45,
    allowUndo: true,
    showDistanceMeter: true,
    summary: '13×13 board · Monte Carlo bot · Standard aids',
  }),
  'very-hard': Object.freeze({
    boardSize: 15,
    botStrategy: 'mc',
    botBudgetMs: 1800,
    botNoise: 0.1,
    botBlunderRate: 0.0,
    botPathRate: 1.0,
    botBlockRate: 1.0,
    botWinRate: 1.0,
    botShortlist: 16,
    botMaxPlayouts: 45000,
    botSwapRadius: 0.5,
    allowUndo: true,
    showDistanceMeter: false,
    summary: '15×15 board · Deep Monte Carlo bot · Distance meter hidden',
  }),
  insane: Object.freeze({
    boardSize: 17,
    botStrategy: 'mc',
    botBudgetMs: 3000,
    botNoise: 0.0,
    botBlunderRate: 0.0,
    botPathRate: 1.0,
    botBlockRate: 1.0,
    botWinRate: 1.0,
    botShortlist: 20,
    botMaxPlayouts: 70000,
    botSwapRadius: 0.55,
    allowUndo: false,
    showDistanceMeter: false,
    summary: '17×17 board · Master Monte Carlo bot · No undo, no meter',
  }),
});

/**
 * Return the full calibrated parameter object for any canonical difficulty ID,
 * rank, or legacy alias (e.g. 'easy' → 'grade-6', 'medium' → 'grade-10', 'hard' → 'hard').
 */
export function getDifficultyConfig(levelOrId = DEFAULT_DIFFICULTY) {
  const id = normalizeDifficulty(levelOrId);
  const info = describeDifficulty(id);
  const params = CALIBRATION_TABLE[id] || CALIBRATION_TABLE[DEFAULT_DIFFICULTY];
  return {
    ...info,
    ...params,
  };
}

export { DIFFICULTY_LEVELS, DEFAULT_DIFFICULTY, describeDifficulty, normalizeDifficulty };
