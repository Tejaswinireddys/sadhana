import { LIVE_ACTION_POSE_SLUGS } from "../client/src/data/liveActionPoseMedia";
import { test, expect } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";
import { AI_TRAINER_LESSON_SLUGS } from "../client/src/data/aiTrainerLessons";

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

test.describe("AI trainer page polish (clips on release hold)", () => {
  for (const slug of AI_TRAINER_LESSON_SLUGS) {
    test(`${slug} shows the static-reference disclosure because the AI trainer is held`, async ({ page }) => {
      await page.goto(`/asanas/${slug}`);
      await expect(page.getByTestId("ai-trainer-lesson")).toHaveCount(0);
      await expect(page.getByTestId("lesson-media-disclosure")).toBeVisible();
      if (slug === "tadasana" || slug === "virabhadrasana-ii") {
        await expect(page.getByTestId(`pose-preview-player-${slug}`)).toBeVisible();
        await expect(page.getByTestId(`pose-page-ai-preview-${slug}`)).toBeVisible();
        await expect(
          page.getByTestId("pose-media-slot").getByTestId("video-player-element"),
        ).toBeVisible();
        await expect(page.getByTestId("lesson-media-disclosure")).toContainText(
          "AI-generated preview",
        );
      } else {
        await expect(page.getByTestId("pose-lesson-media-label")).toContainText(
          "Still image only. This is not a movement demonstration.",
        );
      }
    });
  }

  test("starting the Mountain Pose lesson plays no AI trainer video", async ({ page }) => {
    await page.goto("/asanas/tadasana");
    await page.getByTestId("button-watch-demo-tadasana").click();
    await expect(page.getByTestId("lesson-live-cue")).toBeVisible();
    await expect(page.locator('video[src*="/videos/ai-trainer/"]')).toHaveCount(0);
    await expect(page.getByTestId("pose-lesson-video-tadasana")).toBeVisible();
  });
});

test("asanas grid cards show illustrations, not blank placeholders", async ({ page }) => {
  await page.goto("/asanas");
  await expect(page.getByTestId("chip-pose-count")).toBeVisible();
  // Library cards pass an explicit testId (asana-thumb-*), not the PoseCardVideo default.
  const cards = page.locator('[data-testid^="asana-thumb-"]');
  await expect(cards.first()).toBeVisible();
  const count = await cards.count();
  expect(count).toBeGreaterThan(20);
  // Sample the first 24 cards — each must show a decoded illustration or the
  // intentional withheld/error fallback (never an empty cream box).
  for (let i = 0; i < Math.min(24, count); i++) {
    const card = cards.nth(i);
    await card.scrollIntoViewIfNeeded();
    await expect(card).toHaveAttribute("data-media", "illustration");
    const fallback = card.locator(
      '[data-testid^="pose-image-withheld-"], [data-testid^="pose-image-fallback-"]',
    );
    if ((await fallback.count()) > 0) {
      await expect(fallback.first()).toBeVisible();
      continue;
    }
    const img = card.locator("img[alt]").first();
    await expect(img).toBeVisible();
    await expect
      .poll(async () => img.evaluate((el: HTMLImageElement) => el.naturalWidth > 0))
      .toBe(true);
    // Prefer pre-scaled thumbs (WebP via <picture>, PNG fallback) — never the
    // ~750KB full master on the library grid.
    const urls = await card.evaluate((el) => {
      const picture = el.querySelector("picture");
      const source = picture?.querySelector('source[type="image/webp"]') as HTMLSourceElement | null;
      const image = picture?.querySelector("img") as HTMLImageElement | null;
      return {
        webp: source?.srcset ?? "",
        src: image?.currentSrc || image?.src || "",
      };
    });
    // Photo poses use the whole photo as a light WebP: at this size the 160px
    // square thumb left the person tiny. live-action-media.spec.ts checks those.
    const slug = (await card.getAttribute("data-testid"))!.replace("asana-thumb-", "");
    if ((LIVE_ACTION_POSE_SLUGS as readonly string[]).includes(slug)) {
      expect(urls.src).toContain(`/poses/${slug}.webp`);
      const photo = await page.request.get(urls.src);
      expect((await photo.body()).byteLength).toBeLessThan(100_000);
      continue;
    }
    expect(urls.webp.includes("/poses/thumbs/") || urls.src.includes("/poses/thumbs/")).toBe(true);
  }
  await expect(page.locator('[data-testid^="pose-card-placeholder-"]')).toHaveCount(0);
});
