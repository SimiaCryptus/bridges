import path from "node:path";
import { expect, test, type Page } from "@playwright/test";
import {
  DEFAULT_CALIBRATION_TIERS,
  DemoNarrator,
  DemoReport,
  DemoTimeline,
  SKILL_PROFILES,
  buildPlaytestConfigUrl,
  createSeededRng,
  createStagnationWatchdog,
  getDifficultyMeta,
  installDemoCursor,
  startStaticServer,
  summarizePlaytestTrials,
  writePlaytestArtifacts,
  type PlaytestConfigSnapshot,
  type PlaytestLiveMetrics,
  type PlaytestTrialRecord,
  type SkillProfileName,
  type TrialOutcome,
} from "@cognotik/e2e-demo-kit";
import { DEMO_ROOT, harness, showIntroSplash, showOutroSplash } from "../fixtures/demoHarness.ts";

const PLAYTEST_DIR = path.join(DEMO_ROOT, "playtest");
const TRIALS_PER_TIER = Math.max(
  1,
  Number.parseInt(process.env.PLAYTEST_TRIALS ?? "3", 10) || 3,
);
const TIERS = (process.env.PLAYTEST_TIERS ?? DEFAULT_CALIBRATION_TIERS.join(","))
  .split(",")
  .map((s) => s.trim())
  .filter(Boolean);
const MAX_TRIAL_MS = Math.max(
  6_000,
  Number.parseInt(process.env.PLAYTEST_MAX_TRIAL_MS ?? "14000", 10) || 14_000,
);

const NARRATION = {
  intro:
    "Welcome to the Bridges difficulty calibration report. A fair Playwright bot evaluates visible tiling connectivity with human-like pathfinding heuristics and clicks cells directly on the 3D board.",
  grade3:
    "At Grade 3, a compact 5 by 5 board against a gentle guided bot lets an average player forge a winning bridge quickly.",
  normal:
    "At Grade 10 Normal, an 11 by 11 board against a balanced greedy pathfinding opponent rewards solid connection tactics.",
  insane:
    "At Insane difficulty, a 17 by 17 board against a deep Monte Carlo opponent with no undo and no distance meter tests every move.",
  outro:
    "All trial statistics, difficulty curves, and clickable configuration links are captured in the companion HTML report.",
} as const;

interface VisibleBridgeCell {
  id: number;
  owner: number;
  legal: boolean;
  neighbors: number[];
  screen: { x: number; y: number } | null;
}

interface BridgesVisibleState {
  ready: boolean;
  isMyTurn: boolean;
  myColour: number;
  oppColour: number;
  plies: number;
  arcs: Array<{ owner: number; cells: number[] }>;
  cells: VisibleBridgeCell[];
}

/**
 * 0-1 BFS shortest-path distance from an arc to every cell for `colour`
 * (own cells cost 0, empty cells cost 1, opponent cells are impassable).
 */
function distFromArc(
  cells: VisibleBridgeCell[],
  startCells: number[],
  colour: number,
): Int32Array {
  const INF = 1_000_000;
  const dist = new Int32Array(cells.length).fill(INF);
  const deque: number[] = [];

  for (const id of startCells) {
    const c = cells[id];
    if (!c) continue;
    if (c.owner !== -1 && c.owner !== colour) continue;
    const w = c.owner === colour ? 0 : 1;
    if (w < dist[id]) {
      dist[id] = w;
      if (w === 0) deque.unshift(id);
      else deque.push(id);
    }
  }

  let head = 0;
  while (head < deque.length) {
    const u = deque[head++];
    const du = dist[u];
    for (const v of cells[u].neighbors) {
      const c = cells[v];
      if (!c) continue;
      if (c.owner !== -1 && c.owner !== colour) continue;
      const w = c.owner === colour ? 0 : 1;
      const nd = du + w;
      if (nd < dist[v]) {
        dist[v] = nd;
        if (w === 0) {
          deque[--head] = v;
        } else {
          deque.push(v);
        }
      }
    }
  }
  return dist;
}

/**
 * Fair human-like Bridges move selector:
 * Evaluates each visible pickable cell by how strongly it lies on our shortest
 * connecting path or disrupts the opponent's shortest path, with human jitter
 * and occasional suboptimal moves.
 */
function chooseFairMove(
  state: BridgesVisibleState,
  rng: () => number,
  jitter: number,
  mistakeRate: number,
): VisibleBridgeCell | null {
  const pickable = state.cells.filter((c) => c.legal && c.screen !== null);
  if (pickable.length === 0) return null;

  if (rng() < mistakeRate) {
    return pickable[Math.floor(rng() * pickable.length)];
  }

  const myArcs = state.arcs.filter((a) => a.owner === state.myColour);
  const oppArcs = state.arcs.filter((a) => a.owner === state.oppColour);
  if (myArcs.length < 2 || oppArcs.length < 2) {
    return pickable[Math.floor(rng() * pickable.length)];
  }

  const myD0 = distFromArc(state.cells, myArcs[0].cells, state.myColour);
  const myD1 = distFromArc(state.cells, myArcs[1].cells, state.myColour);
  const oppD0 = distFromArc(state.cells, oppArcs[0].cells, state.oppColour);
  const oppD1 = distFromArc(state.cells, oppArcs[1].cells, state.oppColour);

  let bestCell = pickable[0];
  let bestVal = Infinity;

  for (const c of pickable) {
    const myPathCost = myD0[c.id] + myD1[c.id];
    const oppPathCost = oppD0[c.id] + oppD1[c.id];
    // Lower combined score is better: prioritize advancing our shortest bridge & blocking opponent
    const val = myPathCost * 1.0 + oppPathCost * 0.72 + (rng() - 0.5) * 4.0 * jitter;
    if (val < bestVal) {
      bestVal = val;
      bestCell = c;
    }
  }
  return bestCell;
}

async function runBridgesTrial(
  page: Page,
  appUrl: string,
  difficultyId: string,
  seed: string,
  skill: SkillProfileName,
  options?: { maxMs?: number; captureMid?: (label: string) => Promise<void> },
): Promise<PlaytestTrialRecord> {
  const profile = SKILL_PROFILES[skill];
  const rng = createSeededRng(`${difficultyId}:${seed}:${skill}`);
  const maxMs = options?.maxMs ?? MAX_TRIAL_MS;
  const queryUrl = buildPlaytestConfigUrl(appUrl, {
    difficultyId,
    seed,
    extraParams: { autostart: 1 },
  });

  await page.goto(queryUrl, { waitUntil: "domcontentloaded" });
  await page.waitForFunction(() => {
    const pt = (window as any).__cognotikPlaytest;
    return Boolean(pt && pt.getPhase() === "playing" && pt.getVisibleState()?.ready);
  });
  await page.waitForTimeout(180);

  const watchdog = createStagnationWatchdog({
    maxStagnantMs: 8_000,
    maxTotalMs: maxMs,
  });

  let outcome: TrialOutcome = "timeout";
  let capturedMid = false;

  while (true) {
    const snap = await page.evaluate(() => {
      const pt = (window as any).__cognotikPlaytest;
      if (!pt) return null;
      return {
        phase: pt.getPhase() as string,
        metrics: pt.getMetrics() as PlaytestLiveMetrics,
        visible: pt.getVisibleState() as BridgesVisibleState,
      };
    });
    if (!snap) break;

    if (snap.phase === "won") {
      outcome = "won";
      break;
    }
    if (snap.phase === "lost") {
      outcome = "lost";
      break;
    }

    if (snap.visible.isMyTurn) {
      const choice = chooseFairMove(
        snap.visible,
        rng,
        profile.jitter,
        profile.mistakeRate,
      );
      if (choice && choice.screen) {
        await page.waitForTimeout(Math.round(profile.thinkMs * 0.75));
        await page.mouse.click(choice.screen.x, choice.screen.y);
        await page.waitForTimeout(140);
      } else {
        await page.waitForTimeout(120);
      }
    } else {
      // Wait for opponent AI bot to finish thinking
      await page.waitForTimeout(120);
    }

    if (!capturedMid && options?.captureMid && watchdog.elapsedMs() >= Math.min(3500, maxMs * 0.45)) {
      capturedMid = true;
      await options.captureMid(`${difficultyId} (${seed})`);
    }

    const fp = `${snap.metrics.score}:${snap.visible.plies}:${snap.visible.isMyTurn}`;
    const status = watchdog.tick(fp);
    if (status !== "ok") {
      outcome = status;
      break;
    }
  }

  const finalSnap = await page.evaluate(() => {
    const pt = (window as any).__cognotikPlaytest;
    return {
      cfg: pt.getConfig() as PlaytestConfigSnapshot,
      metrics: pt.getMetrics() as PlaytestLiveMetrics,
    };
  });

  return {
    gameId: "bridges",
    difficultyId,
    difficultyRank: getDifficultyMeta(difficultyId).rank,
    levelOrMode: finalSnap.cfg.levelOrMode ?? "hex",
    seed,
    skillProfile: skill,
    outcome,
    score: finalSnap.metrics.score,
    elapsedMs: Math.max(finalSnap.metrics.elapsedMs, watchdog.elapsedMs()),
    moves: finalSnap.metrics.moves ?? 0,
    progress: finalSnap.metrics.progress ?? 0,
    mistakes: finalSnap.metrics.mistakes ?? 0,
    configUrl: buildPlaytestConfigUrl("../../index.html", {
      difficultyId,
      seed,
    }),
    params: finalSnap.cfg.params,
    custom: finalSnap.metrics.custom,
    timestamp: new Date().toISOString(),
  };
}

test.describe("Bridges — Fair Playtest & Difficulty Calibration", () => {
  test("runs multi-seed difficulty benchmark and builds narrated HTML analysis report", async ({
    page,
  }) => {
    test.setTimeout(300_000);
    const server = await (harness.config.startServer
      ? harness.config.startServer()
      : startStaticServer({
          rootDir: harness.config.repoRoot,
          ...(harness.config.server ?? {}),
        }));

    const timeline = new DemoTimeline({
      slug: "playtest",
      title: "Bridges — Difficulty Playtest & Calibration",
    });
    const report = new DemoReport({
      demoDir: PLAYTEST_DIR,
      demoRoot: DEMO_ROOT,
      slug: "playtest",
      title: "Bridges — Difficulty Playtest & Calibration Report",
      projectName: "Bridges",
      tokensCssPath: harness.config.tokensCssPath,
      timeline,
    });
    const narrator = new DemoNarrator({
      demoDir: PLAYTEST_DIR,
      ...(harness.config.narrator ?? {}),
    });

    report.init();
    await installDemoCursor(page);
    await narrator.prerender(Object.values(NARRATION));
    narrator.start();

    const trials: PlaytestTrialRecord[] = [];

    try {
      await showIntroSplash(page, narrator, {
        badge: "Playtest Analysis",
        title: "Bridges",
        subtitle: "Fair Simulated Player · Empirical Difficulty Calibration",
        commands: ["playtest:bench", "playtest:report"],
      });

      report.startSection("Empirical Benchmark Sweep");
      report.logNarration(NARRATION.intro);

      const showcaseTiers = new Set(["grade-3", "grade-10", "insane"]);
      for (const tier of TIERS) {
        for (let i = 0; i < TRIALS_PER_TIER; i += 1) {
          const seed = `cal-${String(i + 1).padStart(2, "0")}`;
          const isShowcase = i === 0 && showcaseTiers.has(tier);
          const rec = await runBridgesTrial(page, server.url, tier, seed, "average", {
            captureMid: isShowcase
              ? async (label) => {
                  await report.capture(
                    page,
                    `mid-${tier}`,
                    `Live fair-bot 3D connection play at ${label}.`,
                  );
                }
              : undefined,
          });
          trials.push(rec);
        }
      }
      report.endSection("passed");

      report.startSection("Difficulty Contrast Showcase");
      for (const [tier, line] of [
        ["grade-3", NARRATION.grade3],
        ["grade-10", NARRATION.normal],
        ["insane", NARRATION.insane],
      ] as const) {
        report.logNarration(line);
        await narrator.speakDuring(page, line, async () => {
          await runBridgesTrial(page, server.url, tier, "showcase-01", "average", {
            maxMs: narrator.enabled ? 7000 : 2500,
          });
        });
        await report.capture(
          page,
          `showcase-${tier}`,
          `End-of-clip state at ${getDifficultyMeta(tier).label}.`,
        );
      }
      report.endSection("passed");

      const summary = summarizePlaytestTrials(trials, {
        gameId: "bridges",
        gameTitle: "Bridges",
        archetype: "Abstract Strategy / 3D Connection Board",
        scoringMode: "win-rate",
        notes: [
          `Fair shortest-path heuristic bot clicking directly on the 3D tiling canvas (never accessing AI internals).`,
          `Average profile: ${SKILL_PROFILES.average.thinkMs}ms think delay, ${Math.round(SKILL_PROFILES.average.mistakeRate * 100)}% suboptimal-move rate.`,
          `Tested ${TRIALS_PER_TIER} seeded trials across ${TIERS.length} difficulty tiers.`,
        ],
      });
      writePlaytestArtifacts(PLAYTEST_DIR, trials, summary);
      report.attachPlaytestSummary(summary);

      report.startSection("Calibration Summary");
      report.logNarration(NARRATION.outro);
      await narrator.say(page, NARRATION.outro);
      await showOutroSplash(page, narrator);
      report.endSection("passed");

      expect(trials.length).toBeGreaterThan(0);
    } finally {
      const video = page.video();
      await page.close().catch(() => {});
      const rawVideoPath = video ? await video.path().catch(() => undefined) : undefined;
      if (narrator.enabled && rawVideoPath) {
        const composed = narrator.composeVideo(rawVideoPath);
        if (composed) {
          report.setVideo(composed);
        }
      }
      report.write();
      await server.stop();
    }
  });
});
