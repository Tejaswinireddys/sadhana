import { test, expect } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";

test.beforeEach(async ({ page }) => {
  await page.addInitScript((version) => {
    localStorage.setItem(
      "sadhana.legalAck",
      JSON.stringify({ version, acceptedAt: new Date().toISOString() }),
    );
    localStorage.setItem("sadhana.welcome.seen", "1");
    localStorage.setItem("sadhana.onboarding.done", "1");
  }, LEGAL_VERSION);
});

test.describe("teaching step sequence for still poses", () => {
  test("guided player plays the Supported Child's Pose 60s preview", async ({ page }) => {
    await page.goto("/guided");
    await page.getByTestId("button-hub-begin-tired").click();
    await expect(page.getByTestId("session-preflight")).toBeVisible();
    await page.getByTestId("button-begin-guided").click();

    const stage = page.getByTestId("guided-stage-crossfade");
    await expect(stage).toBeVisible({ timeout: 20000 });

    // First pose of "I'm tired" is Supported Child's Pose. Its 60s live-action
    // clip may play as a labelled AI-generated preview, locked to the voiceover.
    // Progressive playback uses <source> children, so the video element has no src.
    await expect(page.locator("[data-testid='ai-trainer-practice-video']")).toHaveCount(0);
    await expect(page.getByTestId("pose-demo-video-salamba-balasana")).toBeVisible({ timeout: 20000 });
    await expect(page.getByTestId("pose-demo-ai-preview-salamba-balasana")).toContainText(
      "AI-generated preview",
    );
  });

  test("reduced motion keeps the labelled still instead of playing the clip", async ({ page }) => {
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.goto("/guided");
    await page.getByTestId("button-hub-begin-tired").click();
    await page.getByTestId("button-begin-guided").click();

    const stage = page.getByTestId("guided-stage-crossfade");
    await expect(stage).toBeVisible({ timeout: 20000 });
    // Reduced motion never paints the video layer, so teaching stays on the still.
    await expect(stage.locator("video")).toHaveCount(1);
    await expect(page.getByTestId("pose-demo-poster-salamba-balasana")).toBeVisible();
  });
});
