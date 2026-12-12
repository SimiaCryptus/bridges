import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  DIFFICULTY_LEVELS,
  DEFAULT_DIFFICULTY,
  getDifficultyConfig,
} from '../src/difficultyConfig.js';
import { tilings, tilingIds } from '../src/tilings/registry.js';
import { generateBoard } from '../src/tilings/Tiling.js';
import { normalize } from '../src/config.js';
import { Game } from '../src/engine/Game.js';
import { chooseMove } from '../src/ai/search.js';

const STRATEGY_ORDER = { guided: 0, greedy: 1, mc: 2 };

test('all 11 difficulty levels have valid, non-NaN, monotonic parameters', () => {
  assert.equal(DIFFICULTY_LEVELS.length, 11);
  const configs = DIFFICULTY_LEVELS.map((lvl) => getDifficultyConfig(lvl.id));

  for (const cfg of configs) {
    assert.ok(typeof cfg.id === 'string' && cfg.id.length > 0);
    assert.ok(typeof cfg.label === 'string' && cfg.label.length > 0);
    assert.ok(typeof cfg.shortLabel === 'string' && cfg.shortLabel.length > 0);
    assert.ok(typeof cfg.summary === 'string' && cfg.summary.length > 0);
    assert.ok(cfg.boardSize >= 3 && cfg.boardSize <= 31 && Number.isInteger(cfg.boardSize));
    assert.ok(cfg.botStrategy in STRATEGY_ORDER);
    for (const key of [
      'botBudgetMs',
      'botNoise',
      'botBlunderRate',
      'botPathRate',
      'botBlockRate',
      'botWinRate',
      'botShortlist',
      'botMaxPlayouts',
      'botSwapRadius',
    ]) {
      assert.ok(Number.isFinite(cfg[key]), `${cfg.id}.${key} must be finite, got ${cfg[key]}`);
    }
    assert.equal(typeof cfg.allowUndo, 'boolean');
    assert.equal(typeof cfg.showDistanceMeter, 'boolean');
  }

  for (let i = 1; i < configs.length; i++) {
    const prev = configs[i - 1];
    const curr = configs[i];
    assert.ok(curr.rank > prev.rank, 'ranks strictly increase');
    assert.ok(curr.boardSize >= prev.boardSize, `${curr.id}.boardSize >= ${prev.id}`);
    assert.ok(
      STRATEGY_ORDER[curr.botStrategy] >= STRATEGY_ORDER[prev.botStrategy],
      `${curr.id}.botStrategy >= ${prev.id}`
    );
    assert.ok(curr.botBudgetMs >= prev.botBudgetMs, `${curr.id}.botBudgetMs >= ${prev.id}`);
    assert.ok(curr.botNoise <= prev.botNoise, `${curr.id}.botNoise <= ${prev.id}`);
    assert.ok(
      curr.botBlunderRate <= prev.botBlunderRate,
      `${curr.id}.botBlunderRate <= ${prev.id}`
    );
    assert.ok(curr.botPathRate >= prev.botPathRate, `${curr.id}.botPathRate >= ${prev.id}`);
    assert.ok(curr.botBlockRate >= prev.botBlockRate, `${curr.id}.botBlockRate >= ${prev.id}`);
    assert.ok(curr.botWinRate >= prev.botWinRate, `${curr.id}.botWinRate >= ${prev.id}`);
    assert.ok(curr.botShortlist >= prev.botShortlist, `${curr.id}.botShortlist >= ${prev.id}`);
    assert.ok(
      curr.botMaxPlayouts >= prev.botMaxPlayouts,
      `${curr.id}.botMaxPlayouts >= ${prev.id}`
    );
    assert.ok(curr.botSwapRadius >= prev.botSwapRadius, `${curr.id}.botSwapRadius >= ${prev.id}`);
    if (!prev.allowUndo) {
      assert.equal(curr.allowUndo, false, `${curr.id}.allowUndo stays false once disabled`);
    }
    if (!prev.showDistanceMeter) {
      assert.equal(
        curr.showDistanceMeter,
        false,
        `${curr.id}.showDistanceMeter stays false once hidden`
      );
    }
  }
});

test('grade-10 (Normal) preserves the exact original Bridges default baseline', () => {
  assert.equal(DEFAULT_DIFFICULTY, 'grade-10');
  const normal = getDifficultyConfig('grade-10');
  assert.equal(normal.boardSize, 11);
  assert.equal(normal.botStrategy, 'greedy');
  assert.equal(normal.botBudgetMs, 250);
  assert.equal(normal.botNoise, 0.5);
  assert.equal(normal.botBlunderRate, 0);
  assert.equal(normal.botSwapRadius, 0.4);
  assert.equal(normal.allowUndo, true);
  assert.equal(normal.showDistanceMeter, true);

  // Legacy aliases map consistently
  assert.equal(getDifficultyConfig('easy').id, 'grade-6');
  assert.equal(getDifficultyConfig('medium').id, 'grade-10');
  assert.equal(getDifficultyConfig('hard').id, 'hard');
});

test('all 11 canonical levels produce legal moves in Bridges and Go modes', () => {
  const bridgesCfg = normalize({ size: 5 }, tilingIds);
  const bridgesBoard = generateBoard(tilings[bridgesCfg.tiling], bridgesCfg);
  const goCfg = normalize({ size: 5, goal: 'go', tiling: 'hex' }, tilingIds);
  const goBoard = generateBoard(tilings[goCfg.tiling], goCfg);

  for (const lvl of DIFFICULTY_LEVELS) {
    const game = new Game(bridgesBoard, bridgesCfg);
    const m = chooseMove(game, { level: lvl.id, budgetMs: 15, seed: lvl.rank });
    assert.ok(game.isLegal(m), `Bridges ${lvl.id} returned illegal move ${m}`);

    const goGame = new Game(goBoard, goCfg);
    const gm = chooseMove(goGame, { level: lvl.id, budgetMs: 15, seed: lvl.rank });
    assert.ok(goGame.isLegal(gm), `Go ${lvl.id} returned illegal move ${gm}`);
  }
});
