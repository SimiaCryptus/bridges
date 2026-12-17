import path from "node:path";
import type { Page } from "@playwright/test";
import {
  createDemoHarness,
  createThreeVendorConfig,
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
} from "@cognotik/e2e-demo-kit";

export {
  demoClick,
  demoClickCanvas,
  demoClickPoint,
  demoDragCanvas,
  demoHoverPoint,
  demoPressKey,
  demoSelect,
  demoSetRange,
  demoType,
  installDemoCursor,
  type EpisodeContext,
};

const E2E_ROOT = path.resolve(import.meta.dirname, "..");
const REPO_ROOT = path.resolve(E2E_ROOT, "..");
const TOKENS_CSS_PATH = path.join(REPO_ROOT, "styles", "tokens.css");

export const harness = createDemoHarness({
  projectName: "Bridges",
  brandLabel: "Bridges · Hex on Any Tiling",
  repoRoot: REPO_ROOT,
  repoUrl: "https://games.cognotik.com/games/bridges/index.html",
  installCmd: "python3 -m http.server 8080",
  tokensCssPath: TOKENS_CSS_PATH,
  defaultTheme: "mainMenu",
  server: createThreeVendorConfig(
    E2E_ROOT,
    "https://cdn.jsdelivr.net/npm/three@0.160.0/",
  ),
});

export const {
  DEMO_ROOT,
  SERIES_DIR,
  setupEpisode,
  defineEpisode,
  showIntroSplash,
  showOutroSplash,
  buildSeriesIndex,
} = harness;

// --- Bridges-specific deterministic 3D & gameplay helpers ---

export interface ScreenCell {
  id: number;
  x: number;
  y: number;
}

/** Wait until Three.js, board mesh, and HUD are rendered and ready for picking. */
export async function waitForBoardReady(page: Page): Promise<void> {
  await page.waitForFunction(() => {
    const app = (window as any).__bridges;
    return Boolean(
      app &&
        app.board &&
        app.board.cells?.length > 0 &&
        app.game &&
        app.renderer?.boardMesh &&
        app.renderer?.camera,
    );
  });
  const welcomePlay = page.locator("#welcome-overlay:not([hidden]) #welcome-play");
  if (await welcomePlay.isVisible().catch(() => false)) {
    await welcomePlay.click();
    await page.locator("#welcome-overlay").waitFor({ state: "hidden", timeout: 5000 }).catch(() => {});
  }
  await page.evaluate(
    () =>
      new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
      ),
  );
}

/**
 * Project a cell's 3D centroid to viewport coordinates and verify that
 * `renderer.pick(x, y)` hits that exact cell and does not sit under `#hud`.
 */
export async function projectCell(
  page: Page,
  cellId: number,
): Promise<ScreenCell | null> {
  return page.evaluate((id) => {
    const app = (window as any).__bridges;
    if (!app?.board || !app?.renderer?.camera || !app?.renderer?.boardMesh) {
      return null;
    }
    const { board, renderer } = app;
    const cell = board.cells[id];
    if (!cell) return null;

    const camera = renderer.camera;
    camera.updateMatrixWorld(true);
    const rect = renderer.canvas.getBoundingClientRect();
    const hudEl = document.getElementById("hud");
    const hudRect = hudEl ? hudEl.getBoundingClientRect() : null;

    const h = renderer.boardMesh.height ?? 0.16;
    const v = camera.position.clone().set(cell.centroid[0], h, -cell.centroid[1]);
    v.project(camera);
    if (v.z < -1 || v.z > 1) return null;

    const sx = rect.left + ((v.x + 1) / 2) * rect.width;
    const sy = rect.top + ((-v.y + 1) / 2) * rect.height;
    if (sx < 24 || sx > rect.width - 24 || sy < 24 || sy > rect.height - 24) {
      return null;
    }
    if (
      hudRect &&
      sx >= hudRect.left - 8 &&
      sx <= hudRect.right + 8 &&
      sy >= hudRect.top - 8 &&
      sy <= hudRect.bottom + 8
    ) {
      return null;
    }
    if (renderer.pick(sx, sy) !== id) return null;
    return { id, x: Math.round(sx), y: Math.round(sy) };
  }, cellId);
}

/** Click a specific cell on the 3D board and wait for the game ply to advance. */
export async function clickCell(
  page: Page,
  cellId: number,
  paced: boolean,
  postDelayMs = 450,
): Promise<void> {
  const pt = await projectCell(page, cellId);
  if (!pt) {
    throw new Error(`Cell ${cellId} is not pickable on screen`);
  }
  const prevPlies = await page.evaluate(
    () => (window as any).__bridges.game.plies as number,
  );
  await demoClickPoint(page, pt.x, pt.y, paced, {
    postPauseMs: paced ? postDelayMs : 40,
  });
  await page.waitForFunction(
    (before) => (window as any).__bridges.game.plies > before,
    prevPlies,
    { timeout: 5000 },
  );
}

/**
 * Find `count` unclaimed, pickable cells closest to the board's geometric center.
 */
export async function findCenterEmptyCells(
  page: Page,
  count: number,
): Promise<number[]> {
  return page.evaluate((n) => {
    const app = (window as any).__bridges;
    const { board, game, renderer } = app;
    const camera = renderer.camera;
    camera.updateMatrixWorld(true);
    const rect = renderer.canvas.getBoundingClientRect();
    const hudRect = document.getElementById("hud")?.getBoundingClientRect();
    const h = renderer.boardMesh.height ?? 0.16;
    const [cx, cy] = board.center;
    const tmp = camera.position.clone();

    const candidates: Array<{ id: number; dist: number }> = [];
    for (const c of board.cells) {
      if (!game.isLegal(c.id)) continue;
      tmp.set(c.centroid[0], h, -c.centroid[1]).project(camera);
      if (tmp.z < -1 || tmp.z > 1) continue;
      const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
      const sy = rect.top + ((-tmp.y + 1) / 2) * rect.height;
      if (sx < 30 || sx > rect.width - 30 || sy < 30 || sy > rect.height - 30) {
        continue;
      }
      if (
        hudRect &&
        sx >= hudRect.left - 8 &&
        sx <= hudRect.right + 8 &&
        sy >= hudRect.top - 8 &&
        sy <= hudRect.bottom + 8
      ) {
        continue;
      }
      if (renderer.pick(sx, sy) !== c.id) continue;
      const dist = Math.hypot(c.centroid[0] - cx, c.centroid[1] - cy);
      candidates.push({ id: c.id, dist });
    }
    candidates.sort((a, b) => a.dist - b.dist);
    return candidates.slice(0, n).map((c) => c.id);
  }, count);
}

/**
 * Find 4 unclaimed, pickable cells `[p1A, p2A, p1B, p2B]` around a central
 * pinched vertex so that claiming them in alternating order creates a genuine
 * 3D arched bridge for Player 1 over Player 2's severed diagonal.
 */
export async function findBridgeCrossingQuartet(
  page: Page,
): Promise<[number, number, number, number] | null> {
  return page.evaluate(() => {
    const app = (window as any).__bridges;
    const { board, game, renderer } = app;
    const camera = renderer.camera;
    camera.updateMatrixWorld(true);
    const rect = renderer.canvas.getBoundingClientRect();
    const hudRect = document.getElementById("hud")?.getBoundingClientRect();
    const h = renderer.boardMesh.height ?? 0.16;
    const [cx, cy] = board.center;
    const tmp = camera.position.clone();

    const isPickable = (id: number): boolean => {
      if (!game.isLegal(id)) return false;
      const c = board.cells[id];
      tmp.set(c.centroid[0], h, -c.centroid[1]).project(camera);
      if (tmp.z < -1 || tmp.z > 1) return false;
      const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
      const sy = rect.top + ((-tmp.y + 1) / 2) * rect.height;
      if (sx < 30 || sx > rect.width - 30 || sy < 30 || sy > rect.height - 30) {
        return false;
      }
      if (
        hudRect &&
        sx >= hudRect.left - 8 &&
        sx <= hudRect.right + 8 &&
        sy >= hudRect.top - 8 &&
        sy <= hudRect.bottom + 8
      ) {
        return false;
      }
      return renderer.pick(sx, sy) === id;
    };

    const verts = board.vertices
      .filter((v: any) => v.interior && v.degree >= 4)
      .map((v: any) => ({
        v,
        dist: Math.hypot(v.p[0] - cx, v.p[1] - cy),
      }))
      .sort((a: any, b: any) => a.dist - b.dist);

    for (const { v } of verts) {
      // Cyclic order around vertex v: pick indices 0, 1, 2, 3 (or spread across degree)
      // (cells[0], cells[2]) and (cells[1], cells[3]) strictly interleave -> crossing chords!
      const d = v.cells.length;
      const i0 = 0;
      const i1 = Math.floor(d / 4) || 1;
      const i2 = Math.floor(d / 2);
      const i3 = Math.floor((3 * d) / 4);
      const quad = [v.cells[i0], v.cells[i1], v.cells[i2], v.cells[i3]];
      if (new Set(quad).size !== 4) continue;
      if (quad.every(isPickable)) {
        // Order: [P1-first, P2-first, P1-second (bridges!), P2-second (cut!)]
        return [quad[0], quad[1], quad[2], quad[3]] as [
          number,
          number,
          number,
          number,
        ];
      }
    }
    return null;
  });
}

/**
 * Compute a shortest winning path of unclaimed, pickable cells for `player`
 * (connecting their two opposite arcs), plus a list of safe filler cells for
 * the opponent that do not intersect the path.
 */
export async function planWinningMatch(
  page: Page,
  player = 0,
): Promise<{ p1Path: number[]; p2Filler: number[] }> {
  return page.evaluate((targetPlayer) => {
    const app = (window as any).__bridges;
    const { board, game, renderer } = app;
    const camera = renderer.camera;
    camera.updateMatrixWorld(true);
    const rect = renderer.canvas.getBoundingClientRect();
    const hudRect = document.getElementById("hud")?.getBoundingClientRect();
    const h = renderer.boardMesh.height ?? 0.16;
    const tmp = camera.position.clone();

    const pickable = new Set<number>();
    for (const c of board.cells) {
      if (!game.isLegal(c.id)) continue;
      tmp.set(c.centroid[0], h, -c.centroid[1]).project(camera);
      if (tmp.z < -1 || tmp.z > 1) continue;
      const sx = rect.left + ((tmp.x + 1) / 2) * rect.width;
      const sy = rect.top + ((-tmp.y + 1) / 2) * rect.height;
      if (sx < 24 || sx > rect.width - 24 || sy < 24 || sy > rect.height - 24) {
        continue;
      }
      if (
        hudRect &&
        sx >= hudRect.left - 8 &&
        sx <= hudRect.right + 8 &&
        sy >= hudRect.top - 8 &&
        sy <= hudRect.bottom + 8
      ) {
        continue;
      }
      if (renderer.pick(sx, sy) === c.id) pickable.add(c.id);
    }

    const myArcs = board.arcs.filter((a: any) => a.owner === targetPlayer);
    if (myArcs.length < 2) return { p1Path: [], p2Filler: [] };
    const startCells: number[] = myArcs[0].cells.filter((id: number) =>
      pickable.has(id),
    );
    const goalSet = new Set<number>(
      myArcs[1].cells.filter((id: number) => pickable.has(id)),
    );

    // BFS from arc 0 to arc 1 over pickable cells (preferring central start cells)
    const [cx, cy] = board.center;
    startCells.sort(
      (a, b) =>
        Math.hypot(board.cells[a].centroid[0] - cx, board.cells[a].centroid[1] - cy) -
        Math.hypot(board.cells[b].centroid[0] - cx, board.cells[b].centroid[1] - cy),
    );

    const parent = new Map<number, number>();
    const queue: number[] = [];
    for (const s of startCells) {
      parent.set(s, -1);
      queue.push(s);
    }

    let found = -1;
    while (queue.length) {
      const cur = queue.shift()!;
      if (goalSet.has(cur)) {
        found = cur;
        break;
      }
      for (const nb of board.cells[cur].neighbors) {
        if (!pickable.has(nb) || parent.has(nb)) continue;
        parent.set(nb, cur);
        queue.push(nb);
      }
    }

    const p1Path: number[] = [];
    if (found >= 0) {
      let cur = found;
      while (cur >= 0) {
        p1Path.push(cur);
        cur = parent.get(cur) ?? -1;
      }
      p1Path.reverse();
    }

    const pathSet = new Set(p1Path);
    const p2Filler = [...pickable]
      .filter((id) => !pathSet.has(id))
      .sort(
        (a, b) =>
          Math.hypot(board.cells[b].centroid[0] - cx, board.cells[b].centroid[1] - cy) -
          Math.hypot(board.cells[a].centroid[0] - cx, board.cells[a].centroid[1] - cy),
      );

    return { p1Path, p2Filler };
  }, player);
}

/** Smoothly orbit the 3D camera by dragging on the open canvas area. */
export async function demoOrbit(
  page: Page,
  dx: number,
  dy: number,
  paced: boolean,
): Promise<void> {
  const startX = 460;
  const startY = 420;
  const steps = paced ? 22 : 4;
  await page.mouse.move(startX, startY);
  if (paced) {
    await page.evaluate(
      ([x, y]) => (window as any).__demoCursorMove?.(x, y),
      [startX, startY],
    );
    await page.waitForTimeout(160);
  }
  await page.mouse.down({ button: "left" });
  for (let i = 1; i <= steps; i++) {
    const nx = Math.round(startX + (dx * i) / steps);
    const ny = Math.round(startY + (dy * i) / steps);
    await page.mouse.move(nx, ny);
    if (paced) {
      await page.evaluate(
        ([x, y]) => (window as any).__demoCursorMove?.(x, y),
        [nx, ny],
      );
      await page.waitForTimeout(20);
    }
  }
  await page.mouse.up({ button: "left" });
  if (paced) await page.waitForTimeout(350);
}

/** Open the modal Settings dialog via the HUD button. */
export async function openSettings(page: Page, paced: boolean): Promise<void> {
  const dialog = page.locator("dialog#settings");
  if (await dialog.evaluate((el: HTMLDialogElement) => el.open)) return;
  await demoClick(
    page,
    page.locator("#hud button", { hasText: "Settings" }),
    paced,
    400,
  );
  await page.waitForFunction(
    () => (document.getElementById("settings") as HTMLDialogElement)?.open,
  );
}

/** Close the modal Settings dialog via its close button. */
export async function closeSettings(page: Page, paced: boolean): Promise<void> {
  const dialog = page.locator("dialog#settings");
  if (!(await dialog.evaluate((el: HTMLDialogElement) => el.open))) return;
  await demoClick(
    page,
    page.locator("dialog#settings button.close"),
    paced,
    350,
  );
  await page.waitForFunction(
    () => !(document.getElementById("settings") as HTMLDialogElement)?.open,
  );
}
