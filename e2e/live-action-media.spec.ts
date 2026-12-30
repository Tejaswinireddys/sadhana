import { test, expect } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";
import { LIVE_ACTION_POSE_SLUGS } from "../client/src/data/liveActionPoseMedia";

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

test.describe("live-action stills and guided lesson video", () => {
  test("asanas cards for the eight live-action slugs load photographic thumbs", async ({ page }) => {
    await page.goto("/asanas");
    await expect(page.getByTestId("chip-pose-count")).toBeVisible();

    for (const slug of LIVE_ACTION_POSE_SLUGS) {
      const card = page.getByTestId(`asana-thumb-${slug}`);
      await expect
        .poll(async () => {
          if ((await card.count()) > 0) return true;
          const more = page.getByTestId("button-load-more-poses");
          if (await more.count()) {
            await more.evaluate((el: HTMLButtonElement) => el.click());
          }
          return (await card.count()) > 0;
        })
        .toBe(true);
      await card.scrollIntoViewIfNeeded();
      await expect(card).toBeVisible();
      await expect
        .poll(() => card.locator("img[alt]").first().evaluate((el: HTMLImageElement) => el.naturalWidth))
        .toBeGreaterThan(0);
      const urls = await card.evaluate((el) => {
        const picture = el.querySelector("picture");
        const source = picture?.querySelector('source[type="image/webp"]') as HTMLSourceElement | null;
        const image = picture?.querySelector("img") as HTMLImageElement | null;
        return {
          webp: source?.srcset ?? "",
          src: image?.currentSrc || image?.src || "",
          width: image?.naturalWidth ?? 0,
        };
      });
      // Library cards are too big for the 160px square thumb: the person came
      // out about 60px wide. They use the whole photo as WebP, and it must stay
      // light, never the ~750KB PNG master.
      expect(urls.src).toContain(`/poses/${slug}.webp`);
      const photo = await page.request.get(urls.src);
      expect((await photo.body()).byteLength).toBeLessThan(100_000);
      expect(urls.width).toBeGreaterThanOrEqual(600);
      expect(urls.webp.includes("?v=") || urls.src.includes("?v=")).toBe(true);
      await expect
        .poll(async () =>
          card.locator("img[alt]").first().evaluate((el: HTMLImageElement) => el.naturalWidth > 0),
        )
        .toBe(true);

      const thumb = await page.request.get(`/poses/thumbs/${slug}.webp`);
      expect(thumb.ok()).toBeTruthy();
      const full = await page.request.get(`/poses/${slug}.webp`);
      expect(full.ok()).toBeTruthy();
    }
  });

  test("Mountain Pose guided lesson plays the live-action video, voiceover, and captions", async ({
    page,
  }) => {
    await page.goto("/asanas/tadasana");
    await page.getByTestId("path-chip-beginner").click();
    await page.getByTestId("button-watch-demo-tadasana").click();
    await expect(page.getByTestId("lesson-live-cue")).toBeVisible();
    await expect(page.getByTestId("lesson-phase")).toContainText("Set up");

    const video = page.getByTestId("pose-lesson-video-tadasana");
    await expect(video).toBeVisible();
    await expect(page.getByTestId("pose-lesson-spoken-caption")).toBeVisible();
    const media = await video.evaluate((el: HTMLVideoElement) => ({
      sources: Array.from(el.querySelectorAll("source")).map((s) => s.getAttribute("src") ?? ""),
      captions: document.querySelector('[data-testid="pose-lesson-spoken-caption"]')?.textContent ?? "",
      poster: el.getAttribute("poster") ?? "",
    }));
    expect(media.sources.some((src) => src.includes("/videos/poses/tadasana."))).toBe(true);
    expect(media.captions.length).toBeGreaterThan(8);
    expect(media.poster.includes("/poses/tadasana.")).toBe(true);
    await expect(page.getByTestId("pose-lesson-media-label")).toContainText("AI-generated preview");
    await expect(page.getByTestId("pose-lesson-static-reference")).toHaveCount(0);
    await expect(page.getByTestId("lesson-media-disclosure")).toContainText("AI-generated preview");

    const audio = page.getByTestId("demo-audio-tadasana");
    await expect(audio).toHaveAttribute("src", /\/audio\/pose-tadasana\.mp3/);
  });

  test("a pose without a live-action clip still shows the labelled still", async ({ page }) => {
    await page.goto("/asanas/marjaryasana-bitilasana");
    await page.getByTestId("button-watch-demo-marjaryasana-bitilasana").click();
    await expect(page.getByTestId("pose-lesson-static-reference")).toBeVisible();
    await expect(page.getByTestId("pose-lesson-media-label")).toContainText(
      "Still image only. This is not a movement demonstration.",
    );
  });
});
