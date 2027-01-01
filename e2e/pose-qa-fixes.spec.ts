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

test.describe("pose page QA fixes", () => {
  test("Mountain lesson uses a tall portrait frame and synced captions", async ({ page }) => {
    await page.setViewportSize({ width: 1280, height: 800 });
    await page.goto("/asanas/tadasana");
    await page.getByTestId("path-chip-beginner").click();
    await expect(page.getByTestId("pose-preview-player-tadasana")).toBeVisible();
    await expect(page.getByTestId("pose-page-ai-preview-tadasana")).toHaveCount(1);
    await expect(page.getByTestId("pose-preview-play-tadasana")).toBeVisible();
    await page.getByTestId("button-watch-demo-tadasana").click();
    const stage = page.getByTestId("demo-hero-tadasana");
    await expect(stage).toBeVisible();
    const box = await stage.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.height).toBeGreaterThan(box!.width);
    expect(box!.height).toBeGreaterThan(400);

    await expect(page.getByTestId("pose-lesson-caption")).toContainText(/Set up/i);
    await page.getByTestId("button-pause-demo-tadasana").click();
    const firstCaption = await page.getByTestId("pose-lesson-spoken-caption").innerText();
    await page.getByTestId("lesson-next").click();
    await expect(page.getByTestId("lesson-phase")).toContainText(/Step 2/);
    await expect(page.getByTestId("pose-lesson-spoken-caption")).not.toHaveText(firstCaption);
    await expect(page.getByTestId("pose-lesson-spoken-caption")).toContainText(/thighs|tailbone|shoulders/i);
    await expect(page.getByTestId("pose-lesson-spoken-caption")).not.toContainText(/hip-width/i);
    const phase = await page.getByTestId("pose-lesson-caption").boundingBox();
    const spoken = await page.getByTestId("pose-lesson-spoken-caption").boundingBox();
    expect(phase && spoken).toBeTruthy();
    const video = await page.getByTestId("pose-lesson-video-tadasana").boundingBox();
    expect(video).not.toBeNull();
    expect(spoken!.y).toBeGreaterThan(video!.y + video!.height * 0.7);
    const cc = await page.getByTestId("pose-lesson-captions-toggle").boundingBox();
    expect(cc).not.toBeNull();
    expect(cc!.x + cc!.width).toBeLessThanOrEqual(box!.x + box!.width + 1);
  });

  test("listen-again card has a play control and one lesson audio element", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await expect(page.getByTestId("pose-listen-again")).toBeVisible();
    await expect(page.getByTestId("button-voice-toggle-tadasana")).toBeVisible();
    await expect(page.getByTestId("scrubber-voice-tadasana")).toBeVisible();
    await expect(page.getByTestId("demo-audio-tadasana")).toHaveCount(0);
    await page.getByTestId("button-watch-demo-tadasana").click();
    await expect(page.getByTestId("demo-audio-tadasana")).toHaveCount(1);
  });

  test("LEVEL pill follows the chip and survives reload", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await page.getByTestId("path-chip-advanced").click();
    await expect(page.getByTestId("pose-level-pill")).toHaveText(/Advanced/i);
    await page.reload();
    await expect(page.getByTestId("path-chip-advanced")).toHaveAttribute("aria-checked", "true");
    await expect(page.getByTestId("pose-level-pill")).toHaveText(/Advanced/i);
  });

  test("a hidden pose cannot be added to today without unhiding", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await page.getByTestId("button-hide-pose").click();
    await page.getByTestId("button-add-today").click();
    await expect(page.getByText(/hidden/i).first()).toBeVisible();
    await expect(page.getByTestId("button-add-today")).toContainText(/Add to today's practice/);
  });

  test("related-pose navigation starts at the top of the next page", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await page.getByTestId("related-poses").scrollIntoViewIfNeeded();
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.getByTestId("related-pose-vrksasana").click();
    await expect(page.getByTestId("text-asana-english")).toHaveText("Tree Pose");
    await expect.poll(async () => page.evaluate(() => window.scrollY)).toBeLessThan(8);
  });

  test("Standing Forward Fold beginner chips list every prop the steps use", async ({ page }) => {
    await page.goto("/asanas/uttanasana");
    await page.getByTestId("path-chip-beginner").click();
    await expect(page.getByTestId("lesson-props")).toContainText("blanket");
    await expect(page.getByTestId("lesson-props")).toContainText("block");
    await expect(page.getByTestId("lesson-props")).toContainText("wedge");
    await expect(page.getByTestId("pose-props-line")).toContainText(/blanket/i);
    await expect(page.getByTestId("pose-props-line")).toContainText(/wedge/i);
  });

  test("Mountain Pose beginner keeps the wall optional and does not repeat hip-width", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await page.getByTestId("path-chip-beginner").click();
    await expect(page.getByTestId("pose-props-line")).toContainText(/optional prop: a clear wall/i);
    await expect(page.getByTestId("pose-props-line")).not.toContainText(/no props needed/i);
    await expect(page.getByTestId("lesson-props")).toContainText("wall");
    const howTo = page.getByTestId("pose-how-to-complete");
    await expect(howTo).toContainText(/hip-width/i);
    const howToText = (await howTo.innerText()).toLowerCase();
    expect(howToText.split("hip-width").length - 1).toBe(1);
    expect(howToText.split("wall").length - 1).toBeLessThanOrEqual(2);
  });

  test("Seated Forward Bend beginner tagline does not say straight legs", async ({ page }) => {
    await page.goto("/asanas/paschimottanasana");
    await page.getByTestId("path-chip-beginner").click();
    await expect(page.getByTestId("text-asana-summary")).toContainText(/bent knees/i);
    await expect(page.getByTestId("text-asana-summary")).not.toContainText(/straight legs/i);
    await page.getByTestId("path-chip-advanced").click();
    await expect(page.getByTestId("text-asana-summary")).toContainText(/straight legs/i);
  });

  test("preview mute control is available", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await expect(page.getByTestId("pose-preview-player-tadasana")).toBeVisible();
    await expect(page.getByTestId("pose-preview-play-tadasana")).toBeVisible();
    await expect(page.getByTestId("pose-preview-mute-tadasana")).toBeVisible();
  });

  test("preview chrome stays visible while the HQ clip is still loading", async ({ page }) => {
    let release!: () => void;
    const held = new Promise<void>((resolve) => {
      release = resolve;
    });
    await page.route("**/videos/poses/tadasana.mp4*", async (route) => {
      await held;
      await route.continue();
    });
    try {
      await page.goto("/asanas/tadasana");
      await expect(page.getByTestId("pose-preview-player-tadasana")).toBeVisible();
      await expect(page.getByTestId("pose-page-ai-preview-tadasana")).toBeVisible();
      await expect(page.getByTestId("pose-preview-play-tadasana")).toBeVisible();
      await expect(page.getByTestId("pose-preview-mute-tadasana")).toBeVisible();
      const video = page.getByTestId("pose-media-slot").getByTestId("video-player-element");
      await expect(video).toBeVisible();
      expect(await video.evaluate((node: HTMLVideoElement) => node.readyState)).toBe(0);
      release();
      await expect
        .poll(async () => video.evaluate((node: HTMLVideoElement) => node.readyState))
        .toBeGreaterThanOrEqual(1);
    } finally {
      release();
    }
  });
});

test.describe("pose lesson at 375px", () => {
  test.use({ viewport: { width: 375, height: 812 } });

  test("portrait lesson stays full width", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await page.getByTestId("button-watch-demo-tadasana").click();
    const stage = await page.getByTestId("demo-hero-tadasana").boundingBox();
    expect(stage).not.toBeNull();
    const video = await page.getByTestId("pose-lesson-video-tadasana").boundingBox();
    expect(video).not.toBeNull();
    expect(video!.height).toBeGreaterThanOrEqual(812 * 0.38);
    expect(video!.width).toBeGreaterThan(160);
    const caption = page.getByTestId("pose-lesson-spoken-caption");
    await expect(caption).toBeVisible();
    const captionBox = await caption.boundingBox();
    const pauseBox = await page.getByTestId("button-pause-demo-tadasana").boundingBox();
    expect(captionBox).not.toBeNull();
    expect(pauseBox).not.toBeNull();
    expect(captionBox!.y).toBeGreaterThanOrEqual(video!.y + video!.height - 1);
    // Bottom nav is about 56px; caption and the main control must sit above it.
    expect(captionBox!.y + captionBox!.height).toBeLessThanOrEqual(812 - 56);
    expect(pauseBox!.y + pauseBox!.height).toBeLessThanOrEqual(812 - 56);
  });
});
