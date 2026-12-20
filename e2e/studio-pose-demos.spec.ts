import { test, expect } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";
import { studioPoseDrafts as studioPoseDemos } from "../client/src/data/studioPoseDrafts";

test.beforeEach(async ({ page }) => {
  await page.addInitScript((version) => {
    localStorage.setItem("sadhana.legalAck", JSON.stringify({ version, acceptedAt: new Date().toISOString() }));
    localStorage.setItem("sadhana.welcome.seen", "1");
    localStorage.setItem("sadhana.onboarding.done", "1");
  }, LEGAL_VERSION);
});

test("the studio filter shows only tutorials and replaces the AI filter", async ({ page }) => {
  await page.goto("/asanas?ai=1");
  await page.getByTestId("filter-studio-video").click();
  await expect(page).toHaveURL(/\/asanas\?studio=1$/);
  await page.reload();
  await expect(page.getByTestId("filter-studio-video")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator('[data-testid^="card-asana-"]')).toHaveCount(studioPoseDemos.size);
  for (const slug of studioPoseDemos.keys()) {
    await expect(page.getByTestId(`badge-studio-video-${slug}`)).toBeVisible();
    const thumb = page.getByTestId(`asana-thumb-${slug}`);
    await thumb.hover();
    await expect(thumb).toHaveAttribute("data-media", "illustration");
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
    if (slug === "tadasana" || slug === "vrksasana") {
      await expect(page.getByRole("dialog")).toContainText("AI-generated instructor");
      await player.evaluate((v: HTMLVideoElement) => v.pause());
      const starts = slug === "tadasana"
        ? [20, 24, 28, 32, 36, 40, 44, 48]
        : [20, 25, 30, 35, 40, 45, 70, 75, 80, 85, 90, 95];
      for (const [index, second] of starts.entries()) {
        await player.evaluate((v: HTMLVideoElement, t) => { v.currentTime = t + 0.1; }, second);
        await expect.poll(() => player.evaluate((v: HTMLVideoElement) => {
          const active = v.textTracks[0].activeCues?.[0] as VTTCue | undefined;
          return v.seeking ? "" : active?.text.split(".")[0];
        })).toBe(index % 2 === 0 ? "Inhale" : "Exhale");
      }
    }
    await player.evaluate((v: HTMLVideoElement) => { v.currentTime = v.duration / 2; });
    await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2);
    await page.getByRole("button", { name: "Close", exact: true }).click();
    await expect(player).toHaveCount(0);
    await page.getByTestId(`button-watch-demo-${slug}`).click();
    await expect(page.getByTestId("lesson-live-cue")).toBeVisible();
    await expect(page.getByTestId("pose-lesson-static-reference")).toHaveAttribute("src", new RegExp(slug));
  });
}

test("the Practice hub plays both sides of Tree Pose in widescreen", async ({ page }) => {
  await page.goto("/guided");
  await page.getByTestId("featured-demo-vrksasana").click();
  const player = page.getByTestId("studio-demo-player");
  await expect(player).toHaveAttribute("src", studioPoseDemos.get("vrksasana")!.mp4);
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  expect(await player.evaluate((v: HTMLVideoElement) => v.duration)).toBeCloseTo(110, 1);
  await player.evaluate((v: HTMLVideoElement) => { v.currentTime = 70; });
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(70);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("practice-hub")).toBeVisible();
});

test("the Practice hub plays the full Mountain Pose video directly", async ({ page }) => {
  const portrait = studioPoseDemos.get("tadasana")!.portrait!;
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/guided");
  const watch = page.getByTestId("featured-demo-tadasana");
  await expect(watch).toBeInViewport({ ratio: 1 });
  await watch.click();
  const video = page.getByTestId("studio-demo-player");
  await expect(video).toHaveAttribute("src", portrait.mp4);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await expect(video).toBeInViewport({ ratio: 1 });
  expect((await video.boundingBox())!.height).toBeGreaterThan(500);
  expect(await video.evaluate((v: HTMLVideoElement) => v.duration)).toBeCloseTo(60, 1);
  await video.evaluate((v: HTMLVideoElement) => { v.currentTime = 23; });
  await page.setViewportSize({ width: 812, height: 375 });
  await expect(video).toHaveAttribute("src", portrait.mp4);
  await expect.poll(() => video.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(23);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("practice-hub")).toBeVisible();
});

test("Mountain Pose shows movement during entry, breath and release", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto("/guided");
  await page.getByTestId("featured-demo-tadasana").click();
  const player = page.getByTestId("studio-demo-player");
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.readyState)).toBeGreaterThanOrEqual(2);
  const changes = await player.evaluate(async (video: HTMLVideoElement) => {
    video.pause();
    // Sample only the trainer. The animated breath timer could otherwise mask a still image.
    const canvas = document.createElement("canvas");
    canvas.width = 96;
    canvas.height = 144;
    const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
    async function frame(time: number) {
      await new Promise<void>((resolve) => {
        video.addEventListener("seeked", () => resolve(), { once: true });
        video.currentTime = time;
      });
      ctx.drawImage(video, 0, 0, 720, 1080, 0, 0, canvas.width, canvas.height);
      return ctx.getImageData(0, 0, canvas.width, canvas.height).data;
    }
    const fractions = [];
    for (const [start, end] of [[0.5, 5], [20.1, 23.9], [52.1, 55.9]]) {
      const a = await frame(start);
      const b = await frame(end);
      let changed = 0;
      for (let i = 0; i < a.length; i += 4) {
        if (Math.abs(a[i] - b[i]) > 30) changed++;
      }
      fractions.push(changed / (canvas.width * canvas.height));
    }
    return fractions;
  });
  for (const fraction of changes) expect(fraction).toBeGreaterThan(0.025);
});

test("a practice preview can play a tutorial without starting the session", async ({ page }) => {
  await page.goto("/asanas/tadasana");
  await page.getByTestId("button-practice-now").click();
  await page.getByTestId("premood-skip").click();
  await expect(page.getByTestId("featured-demo-tadasana")).toBeVisible();
  const preview = page.getByTestId("preflight-poses");
  await preview.locator("summary").click();
  await preview.getByTestId("studio-demo-tadasana").click();
  await expect(page.getByTestId("studio-demo-player")).toHaveAttribute("src", studioPoseDemos.get("tadasana")!.mp4);
  const player = page.getByTestId("studio-demo-player");
  await expect(page.getByRole("dialog").getByRole("heading")).toBeFocused();
  await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(0);
  await page.keyboard.press("Escape");
  await expect(page.getByTestId("studio-demo-player")).toHaveCount(0);
  await expect(page.getByTestId("button-begin-guided")).toBeVisible();
});

test("Mountain Pose video freezes guided practice and preserves the pause setting", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto("/asanas/tadasana");
  await page.getByTestId("button-practice-now-sticky").click();
  await page.getByTestId("premood-skip").click();
  await page.getByTestId("button-begin-guided").click();
  const practice = page.getByTestId("guided-session");
  const watch = practice.getByTestId("studio-demo-tadasana");
  const player = page.getByTestId("studio-demo-player");
  await expect(watch).toBeInViewport();
  for (const paused of [false, true]) {
    if (paused) await page.getByTestId("button-pause-guided").click();
    await watch.click();
    await expect(practice).toHaveAttribute("data-clock-frozen", "true");
    const timer = page.getByTestId("guided-countdown");
    const before = await timer.innerText();
    await expect.poll(() => player.evaluate((v: HTMLVideoElement) => v.currentTime)).toBeGreaterThan(1);
    await expect(page.getByTestId("guided-audio")).toHaveJSProperty("paused", true);
    expect(await timer.innerText()).toBe(before);
    await page.keyboard.press("Escape");
    await expect(player).toHaveCount(0);
    await expect(practice).toHaveAttribute("data-clock-frozen", String(paused));
  }
});
