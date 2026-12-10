import { test, expect } from "@playwright/test";
import {
  clickCell,
  closeSettings,
  defineEpisode,
  demoClick,
  demoSelect,
  openSettings,
  planWinningMatch,
  showIntroSplash,
  showOutroSplash,
  waitForBoardReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Let's see how a match concludes when a player completes a winning chain, and how ThemeCAD palettes transform the entire three-dimensional scene.",
  winningChain:
    "On a compact five-by-five hex board, Player One builds a direct path from rail to rail. The moment the final tile lands, the winning chain illuminates and the victory banner appears.",
  shareLink:
    "Every move is encoded directly into the page URL, so clicking Copy Link shares the exact match state for instant replay without any server.",
  themes:
    "Open Settings to switch live between ten perceptual color themes — from crisp daylight New Game, to glowing Synthwave, to rich Jungle Biome — without resetting the board.",
  display:
    "You can also fine-tune tile borders and link bars on the fly to highlight spanning chains cleanly.",
  closing:
    "That completes our tour of Bridges. Pick a tiling, connect your rails, and enjoy the game!",
} as const;

defineEpisode(
  test,
  {
    slug: "04-winning-paths-and-themes",
    title: "Episode 4 — Winning Paths & Themes",
    testTitle: "Episode 4: Completing a winning path, shareable links, and ThemeCAD themes",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 4",
      title: "Winning Paths & Themes",
      subtitle: "Complete a winning connection, share the replay URL, and style with ThemeCAD.",
      commands: ["Winning Chain", "Copy Link", "ThemeCAD"],
    });

    await page.goto(`${appUrl}#t=hex&o=rhombus&s=5&p=2&e=centroid&c=bridge`);
    await waitForBoardReady(page);
    await narrator.say(page, NARRATION.intro);

    // Deterministically compute a shortest winning path for Player 1 and play it out.
    const { p1Path, p2Filler } = await planWinningMatch(page, 0);
    expect(p1Path.length).toBeGreaterThanOrEqual(3);
    expect(p2Filler.length).toBeGreaterThanOrEqual(p1Path.length - 1);

    await narrator.speakDuring(page, NARRATION.winningChain, async () => {
      for (let i = 0; i < p1Path.length; i++) {
        await clickCell(page, p1Path[i], paced, 320);
        const phase = await page.evaluate(
          () => (window as any).__bridges.game.phase as string,
        );
        if (phase === "won") break;
        if (i < p2Filler.length) {
          await clickCell(page, p2Filler[i], paced, 260);
        }
      }
      await page.waitForFunction(
        () => (window as any).__bridges.game.phase === "won",
        undefined,
        { timeout: 5000 },
      );
      if (paced) await page.waitForTimeout(500);
    });

    await expect(page.locator("#hud .status")).toContainText("Player 1 wins");
    await demo.capture(
      page,
      "winning-path",
      "Player 1 connects both opposite rails, lighting up the winning chain.",
    );

    // Show URL hash encoding (Copy link)
    await narrator.speakDuring(page, NARRATION.shareLink, async () => {
      const hash = await page.evaluate(() => location.hash);
      expect(hash).toContain("m=");
      await demoClick(
        page,
        page.locator("#hud button", { hasText: "Copy link" }),
        paced,
        450,
      );
    });

    // Cycle through 3 contrasting ThemeCAD themes live without resetting the won board!
    await narrator.speakDuring(page, NARRATION.themes, async () => {
      await openSettings(page, paced);
      await demoClick(
        page,
        page.locator('button.theme-card[data-theme-id="newGame"]'),
        paced,
        450,
      );
      await closeSettings(page, paced);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "newGame");
      await demo.capture(
        page,
        "theme-new-game",
        "New Game light ThemeCAD palette applied live to the completed board.",
      );

      await openSettings(page, paced);
      await demoClick(
        page,
        page.locator('button.theme-card[data-theme-id="synthwave"]'),
        paced,
        450,
      );
      await closeSettings(page, paced);
      await expect(page.locator("html")).toHaveAttribute("data-theme", "synthwave");
      await demo.capture(
        page,
        "theme-synthwave",
        "Synthwave neon ThemeCAD palette with high-contrast player tiles and rails.",
      );

      await openSettings(page, paced);
      await demoClick(
        page,
        page.locator('button.theme-card[data-theme-id="jungleBiome"]'),
        paced,
        450,
      );
    });

    // Tune Display options (spanning borders) while in Settings, then close and capture
    await narrator.speakDuring(page, NARRATION.display, async () => {
      await demoSelect(page, page.locator("#set-borders"), "spanning", paced, 400);
      await closeSettings(page, paced);
    });

    await expect(page.locator("html")).toHaveAttribute(
      "data-theme",
      "jungleBiome",
    );
    await demo.capture(
      page,
      "theme-jungle-biome",
      "Jungle Biome ThemeCAD palette with spanning border mode highlighting the winning path.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
