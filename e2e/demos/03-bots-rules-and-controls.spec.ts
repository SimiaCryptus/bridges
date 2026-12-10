import { test, expect } from "@playwright/test";
import {
  clickCell,
  closeSettings,
  defineEpisode,
  demoClick,
  demoSelect,
  findCenterEmptyCells,
  openSettings,
  showIntroSplash,
  showOutroSplash,
  waitForBoardReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Whether you are practicing solo or tuning tournament rules, Bridges includes built-in bots, instant undo, the pie rule, and even a full Go ruleset.",
  botPlay:
    "Assigning Player Two to an easy bot lets you play against an AI opponent that thinks in a background thread and replies automatically.",
  undo: "Hit Undo, or press U, and Bridges steps back cleanly over the bot's reply so you can test a different line immediately.",
  pieRule:
    "With the pie rule enabled, Player Two can click Swap Sides after the opening move to take over the first tile and neutralize first-player advantage.",
  goMode:
    "Change the goal to Go, and the same three-dimensional tiling becomes a territory game with captures, passing, and live area scoring.",
  closing:
    "From solo bot matches to Go on exotic tilings, the controls stay fast and responsive. Finally, let's complete a winning path and customize the board's look.",
} as const;

defineEpisode(
  test,
  {
    slug: "03-bots-rules-and-controls",
    title: "Episode 3 — Bots, Rules & Controls",
    testTitle: "Episode 3: Bot opponent, Undo, Pie rule swap, and Go mode",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 3",
      title: "Bots, Rules & Controls",
      subtitle: "Play against AI bots, undo turns, swap with the pie rule, or switch to Go.",
      commands: ["Easy Bot", "Undo (U)", "Pie Rule", "Go Mode"],
    });

    // Start on a compact 5x5 Hex board so bot responses are brisk and legible.
    await page.goto(`${appUrl}#t=hex&o=rhombus&s=5&p=2&e=centroid&c=bridge`);
    await waitForBoardReady(page);
    await narrator.say(page, NARRATION.intro);

    // 1. Configure Player 2 as Easy Bot and play a move
    await narrator.speakDuring(page, NARRATION.botPlay, async () => {
      await openSettings(page, paced);
      await demoSelect(page, page.locator("#set-bot1"), "easy", paced, 400);
      await closeSettings(page, paced);
      await waitForBoardReady(page);

      const [firstCell] = await findCenterEmptyCells(page, 1);
      await clickCell(page, firstCell, paced, 400);
      // Wait for bot reply (plies reaches 2)
      await page.waitForFunction(
        () => (window as any).__bridges.game.plies >= 2,
        undefined,
        { timeout: 10_000 },
      );
      if (paced) await page.waitForTimeout(450);
    });

    await expect(page.locator("#hud .bot")).toContainText("easy bot");
    await expect(page.locator("#hud .status")).toContainText("move 3");
    await demo.capture(
      page,
      "bot-match",
      "Player 2 easy bot automatically replies in a background Web Worker.",
    );

    // 2. Undo steps back over both the bot's reply and Player 1's move
    await narrator.speakDuring(page, NARRATION.undo, async () => {
      await demoClick(
        page,
        page.locator("#hud button", { hasText: "Undo" }),
        paced,
        500,
      );
      await page.waitForFunction(
        () => (window as any).__bridges.game.plies === 0,
      );
    });

    await expect(page.locator("#hud .status")).toContainText("move 1");
    await demo.capture(
      page,
      "after-undo",
      "Clicking Undo steps back cleanly over the bot's reply to Player 1's turn.",
    );

    // 3. Enable Pie Rule (human vs human), play move 1, and click Swap Sides
    await narrator.speakDuring(page, NARRATION.pieRule, async () => {
      await openSettings(page, paced);
      await demoSelect(page, page.locator("#set-bot1"), "human", paced, 300);
      await demoClick(page, page.locator("#set-pie"), paced, 350);
      await closeSettings(page, paced);
      await waitForBoardReady(page);

      const [openCell] = await findCenterEmptyCells(page, 1);
      await clickCell(page, openCell, paced, 450);
      const swapBtn = page.locator("#hud button", { hasText: "Swap sides" });
      await expect(swapBtn).toBeVisible();
      await demoClick(page, swapBtn, paced, 500);
    });

    const swapped = await page.evaluate(
      () => (window as any).__bridges.game.swapped as boolean,
    );
    expect(swapped).toBe(true);
    await demo.capture(
      page,
      "pie-rule-swap",
      "After Player 2 invokes the pie rule, seats swap colors seamlessly.",
    );

    // 4. Switch Goal to Go, place stones, and show Pass + area scoring
    await narrator.speakDuring(page, NARRATION.goMode, async () => {
      await openSettings(page, paced);
      await demoSelect(page, page.locator("#set-goal"), "go", paced, 450);
      await closeSettings(page, paced);
      await waitForBoardReady(page);

      const goCells = await findCenterEmptyCells(page, 2);
      for (const id of goCells) {
        await clickCell(page, id, paced, 400);
      }
      const passBtn = page.locator("#hud button", { hasText: "Pass" });
      await expect(passBtn).toBeVisible();
      await demoClick(page, passBtn, paced, 450);
    });

    await expect(page.locator("#hud .status")).toContainText("1 pass in a row");
    await expect(page.locator("#hud .meter").first()).toContainText("pts");
    await demo.capture(
      page,
      "go-mode",
      "Go ruleset active on a Hex tiling with Pass control and live area scoring.",
    );

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
