import { test, expect } from "@playwright/test";
import {
  clickCell,
  closeSettings,
  defineEpisode,
  demoSelect,
  demoSetRange,
  findCenterEmptyCells,
  openSettings,
  showIntroSplash,
  showOutroSplash,
  waitForBoardReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Bridges turns one connection engine into eleven distinct board games by swapping the underlying tessellation and outline shape.",
  hex: "Opening Settings lets you choose any tiling. Classic Hexagons create a clean degree-three board where draws are mathematically impossible.",
  exotic:
    "Switching to Cairo Pentagons or a Tri-Hexagonal kagome lattice transforms the geometry and tactics, updating the live topology readout as you go.",
  sizeAndPlayers:
    "Drag the size slider for a quick tactical duel or a sprawling marathon, or switch the outline to Hexagon to open a three-player board with three pairs of opposite rails.",
  closing:
    "Every tiling and outline reshapes how chains form and cross. Next, we look at bots, undo, the pie rule, and Go mode.",
} as const;

defineEpisode(
  test,
  {
    slug: "02-tessellations-and-sizes",
    title: "Episode 2 — Tessellations & Board Sizes",
    testTitle: "Episode 2: Switching tessellations, board sizes, and 3-player hexagon outline",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 2",
      title: "Tessellations & Board Sizes",
      subtitle: "Swap between 11 mathematical tilings, board sizes, and 3-player outlines.",
      commands: ["Hexagon", "Cairo Pentagons", "3 Players"],
    });

    await page.goto(appUrl);
    await waitForBoardReady(page);
    await narrator.say(page, NARRATION.intro);

    // Open Settings and select classic Hexagons
    await narrator.speakDuring(page, NARRATION.hex, async () => {
      await openSettings(page, paced);
      await demo.capture(
        page,
        "settings-dialog",
        "Settings modal showing tiling selector, outline, size slider, and topology readout.",
      );
      await demoSelect(page, page.locator("#set-tiling"), "hex", paced, 500);
      await expect(page.locator("dialog#settings .badge")).toContainText("clean");
      await closeSettings(page, paced);
      await waitForBoardReady(page);
    });

    await expect(page.locator("#hud .summary-text")).toContainText("Hexagonal");
    await expect(page.locator("#hud .badge.clean")).toContainText("clean");
    await demo.capture(
      page,
      "hex-classic",
      "Classic Hexagonal tiling — clean degree-3 topology where draws are impossible.",
    );

    // Switch to Cairo Pentagons and play a couple of claims to show the geometry
    await narrator.speakDuring(page, NARRATION.exotic, async () => {
      await openSettings(page, paced);
      await demoSelect(page, page.locator("#set-tiling"), "cairo", paced, 450);
      await closeSettings(page, paced);
      await waitForBoardReady(page);
      const cells = await findCenterEmptyCells(page, 2);
      for (const id of cells) {
        await clickCell(page, id, paced, 380);
      }
    });

    await expect(page.locator("#hud .summary-text")).toContainText("Cairo");
    await demo.capture(
      page,
      "cairo-pentagons",
      "Cairo pentagonal tiling with pinched degree-4 vertices and claimed tiles.",
    );

    // Resize and switch outline to Hexagon for 3-player mode on Tri-Hexagonal (kagome)
    await narrator.speakDuring(page, NARRATION.sizeAndPlayers, async () => {
      await openSettings(page, paced);
      await demoSelect(page, page.locator("#set-tiling"), "triHex", paced, 350);
      await demoSelect(
        page,
        page.locator("#set-outline"),
        "hexagon",
        paced,
        400,
      );
      await demoSetRange(page, page.locator("#set-size"), 7, paced, 450);
      await closeSettings(page, paced);
      await waitForBoardReady(page);
      const cells = await findCenterEmptyCells(page, 3);
      for (const id of cells) {
        await clickCell(page, id, paced, 380);
      }
    });

    await expect(page.locator("#hud .seat")).toHaveCount(3);
    await expect(page.locator("#hud .summary-text")).toContainText("size 7");
    await demo.capture(
      page,
      "three-player-hexagon",
      "Three-player hexagonal outline on a Tri-Hexagonal kagome board at size 7.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
