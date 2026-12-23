import { test, expect } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";
import { studioPoseDemos } from "../shared/studioPreviews";

test.beforeEach(async ({ page }) => {
  await page.addInitScript((version) => {
    localStorage.setItem("sadhana.legalAck", JSON.stringify({ version, acceptedAt: new Date().toISOString() }));
    localStorage.setItem("sadhana.welcome.seen", "1");
    localStorage.setItem("sadhana.onboarding.done", "1");
  }, LEGAL_VERSION);
});

test("the incorrect Mountain Pose preview stays unpublished", async ({ page, request }) => {
  expect(studioPoseDemos.size).toBe(0);
  await page.goto("/asanas?studio=1");
  await expect(page.getByTestId("filter-studio-video")).toHaveCount(0);
  await expect(page.getByTestId("studio-demo-tadasana")).toHaveCount(0);

  await page.goto("/asanas/tadasana");
  await expect(page.getByTestId("studio-demo-tadasana")).toHaveCount(0);
  await expect(page.getByTestId("card-gemini-pose-video-tadasana")).toBeVisible();

  await page.goto("/guided");
  await expect(page.getByTestId("featured-demo-tadasana")).toHaveCount(0);
  await expect(page.getByTestId("hub-all-previews")).toHaveCount(0);

  await page.goto("/welcome");
  await expect(page.getByTestId("landing-pose-previews")).toHaveCount(0);

  await page.goto("/");
  await expect(page.getByTestId("home-discover-previews")).toHaveCount(0);

  const rejected = await request.get("/videos/studio/tadasana-v5.mp4");
  expect(rejected.status()).toBe(404);
  expect(rejected.headers()["content-type"] ?? "").toMatch(/json/);
});

test("the studio filter shows only tutorials and replaces the AI filter", async ({ page }) => {
  test.skip(studioPoseDemos.size === 0, "No studio preview currently passes pose review");
  await page.goto("/asanas?ai=1");
  await page.getByTestId("filter-studio-video").click();
  await expect(page).toHaveURL(/\/asanas\?studio=1$/);
  await page.reload();
  await expect(page.getByTestId("filter-studio-video")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-testid^="card-asana-"]')).toHaveCount(studioPoseDemos.size);
  for (const slug of studioPoseDemos.keys()) {
    const preview = page.getByTestId(`studio-demo-${slug}`);
    await expect(preview).toBeVisible();
    await expect(preview).toContainText("Unreviewed preview");
    await expect(preview.locator("img")).toHaveAttribute("src", studioPoseDemos.get(slug)!.poster);
  }
});

for (const [slug, demo] of studioPoseDemos) {
  test(`${slug} opens its own studio tutorial separately from timed cues`, async ({ page }) => {
    const thirdPartyVideo: string[] = [];
    page.on("request", request => {
      const url = new URL(request.url());
      if (/youtube|youtu\.be|ytimg|googlevideo/.test(url.hostname)
        || (request.resourceType() === "media" && url.origin !== new URL(page.url()).origin)) {
        thirdPartyVideo.push(url.href);
      }
    });
    await page.setViewportSize({ width: 375, height: 812 });
    await page.goto(`/asanas/${slug}`);
    const watch = page.getByTestId(`studio-demo-${slug}`);
    await expect(watch.locator("img")).toHaveAttribute("src", demo.poster);
    await expect(page.getByTestId("ai-trainer-lesson")).toHaveCount(0);
    await expect(page.getByTestId(`card-gemini-pose-video-${slug}`)).toHaveCount(0);
    const player = page.getByTestId("studio-demo-player");
    await expect(player).toHaveCount(0);
    await watch.click();
    await expect(player).toBeInViewport({ ratio: 1 });
    await expect(player).toHaveAttribute("src", demo.portrait?.mp4 ?? demo.mp4);
    await expect(player.locator("track")).toHaveAttribute("src", demo.captions);
    await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
    await expect(player.evaluate((v: HTMLVideoElement) => v.videoHeight)).resolves.toBe(demo.portrait ? 1280 : 1080);
    await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.textTracks[0]?.cues?.length ?? 0)).toBeGreaterThan(0);
    expect(await player.evaluate((v: HTMLVideoElement) => v.duration)).toBeCloseTo(demo.seconds, 1);
    expect(thirdPartyVideo).toEqual([]);
    await player.evaluate((v: HTMLVideoElement) => { v.currentTime = v.duration / 2; });
    await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(player).toHaveCount(0);
    await page.getByTestId(`button-watch-demo-${slug}`).click();
    await expect(page.getByTestId("lesson-live-cue")).toBeVisible();
    await expect(watch).toHaveCount(0);
    await expect(player).toHaveCount(0);
    await expect(page.getByTestId("pose-lesson-static-reference")).toHaveAttribute("src", new RegExp(slug));
  });
}

test("a practice preview can play a tutorial without starting the session", async ({ page }) => {
  test.skip(studioPoseDemos.size === 0, "No studio preview currently passes pose review");
  const slug = [...studioPoseDemos.keys()][0]!;
  await page.goto(`/asanas/${slug}`);
  await page.getByTestId("button-practice-now").click();
  await page.getByTestId("premood-skip").click();
  await expect(page.getByTestId(`featured-demo-${slug}`)).toBeVisible();
  const preview = page.getByTestId("preflight-poses");
  await preview.locator("summary").click();
  await preview.getByTestId(`studio-demo-${slug}`).click();
  await expect(page.getByTestId("studio-demo-player")).toHaveAttribute("src", studioPoseDemos.get(slug)!.mp4);
  const player = page.getByTestId("studio-demo-player");
  await expect(page.getByRole("dialog").getByRole("heading")).toBeFocused();
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("studio-demo-player")).toHaveCount(0);
  await expect(page.getByTestId("button-begin-guided")).toBeVisible();
});

test("timed guided practice offers no studio preview", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/asanas/tadasana");
  await page.getByTestId("button-practice-now-sticky").click();
  await page.getByTestId("premood-skip").click();
  await page.getByTestId("button-begin-guided").click();
  const practice = page.getByTestId("guided-session");
  await expect(practice).toBeVisible();
  await expect(page.getByTestId("studio-demo-tadasana")).toHaveCount(0);
  await expect(page.locator('video[src*="/videos/studio/"]')).toHaveCount(0);
});
