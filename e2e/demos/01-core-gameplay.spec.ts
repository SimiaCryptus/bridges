import { test, expect } from "@playwright/test";
import {
  clickCell,
  defineEpisode,
  demoOrbit,
  demoPressKey,
  findBridgeCrossingQuartet,
  findCenterEmptyCells,
  showIntroSplash,
  showOutroSplash,
  waitForBoardReady,
} from "../fixtures/demoHarness";

const NARRATION = {
  intro:
    "Welcome to Bridges — a three-dimensional generalization of classic Hex played across eleven mathematical tessellations.",
  claim:
    "Click any empty tile to claim it. Each player races to build an unbroken chain between their two opposite colored rails, while the live connection meter tracks how many moves remain.",
  bridge:
    "On pinched tilings where four or more tiles meet at a corner, diagonal claims can cross. The earlier connection arches gracefully overhead as a three-dimensional bridge, cleanly severing the rival path beneath it.",
  camera:
    "Drag anywhere to orbit the board, tap T for a flat top-down study view, and press R to glide smoothly back home.",
  closing:
    "That covers the fundamentals of claiming tiles, forming bridges, and navigating the board. Next, we explore tessellations, board shapes, and sizes.",
} as const;

defineEpisode(
  test,
  {
    slug: "01-core-gameplay",
    title: "Episode 1 — Core Gameplay & Bridges",
    testTitle: "Episode 1: Core gameplay, claims, bridges, and camera controls",
    narrationLines: Object.values(NARRATION),
  },
  async ({ page, demo, narrator, appUrl, paced }) => {
    await showIntroSplash(page, narrator, {
      badge: "Episode 1",
      title: "Core Gameplay & Bridges",
      subtitle: "Claim tiles, connect opposite rails, and cross rivals with 3D bridges.",
      commands: ["Click Tile", "3D Bridge", "Orbit / T / R"],
    });

    // Use a crisp 7x7 square grid so individual tiles and arched bridges read clearly.
    await page.goto(`${appUrl}#t=square&o=rhombus&s=7&p=2&e=centroid&c=bridge`);
    await waitForBoardReady(page);
    await expect(page.locator("#hud .status")).toContainText("Player 1 to move");

    await narrator.say(page, NARRATION.intro);
    await demo.capture(
      page,
      "opening",
      "Opening 3D board on a 7×7 square tiling with colored rails and live HUD.",
    );

    // Claim a quartet around a central pinched vertex so we show both regular claims
    // and the signature 3D arched bridge crossing rule.
    const quartet = await findBridgeCrossingQuartet(page);
    expect(quartet).not.toBeNull();
    const [p1A, p2A, p1B, p2B] = quartet!;

    await narrator.speakDuring(page, NARRATION.claim, async () => {
      await clickCell(page, p1A, paced, 450);
      await clickCell(page, p2A, paced, 450);
    });

    await expect(page.locator("#hud .status")).toContainText("move 3");
    await demo.capture(
      page,
      "claims-and-links",
      "Both players claim opening tiles as connection meters update in the HUD.",
    );

    await narrator.speakDuring(page, NARRATION.bridge, async () => {
      await clickCell(page, p1B, paced, 500);
      await clickCell(page, p2B, paced, 500);
      // Add two nearby follow-up moves so the board looks lively
      const extras = await findCenterEmptyCells(page, 2);
      for (const cellId of extras) {
        await clickCell(page, cellId, paced, 380);
      }
    });

    const bridgeCount = await page.evaluate(
      () => (window as any).__bridges.game.bridges.length as number,
    );
    expect(bridgeCount).toBeGreaterThan(0);

    await demo.capture(
      page,
      "arched-bridge",
      "Player 1's earlier diagonal arches over Player 2's severed crossing as a 3D bridge.",
    );

    await narrator.speakDuring(page, NARRATION.camera, async () => {
      await demoOrbit(page, 180, -45, paced);
      await demoPressKey(page, "t", paced, 700);
      await page.waitForTimeout(paced ? 200 : 120);
      await demo.capture(
        page,
        "top-down-camera",
        "Top-down study view (T) after orbiting the 3D board.",
      );
      await demoPressKey(page, "r", paced, 650);
    });

    await narrator.say(page, NARRATION.closing);
    await showOutroSplash(page, narrator);
  },
);
