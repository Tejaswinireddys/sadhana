import { test, expect, type Page } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";

/**
 * The poses marked done in docs/pose-fix-progress.md, on a phone.
 *
 * The timing and wording rules are unit-tested in
 * client/src/data/poseLevelGuides.test.ts; this file covers what only a
 * browser can show: where the caption sits, that one player plays at a time,
 * that the level survives a reload, and that both sides are taught.
 */
const DONE = [
  { slug: "tadasana", video: true, sided: false },
  { slug: "uttanasana", video: true, sided: false },
  { slug: "savasana", video: true, sided: false },
  { slug: "urdhva-hastasana", video: true, sided: false },
  { slug: "vrksasana", video: true, sided: true },
  { slug: "virabhadrasana-ii", video: true, sided: true },
  { slug: "balasana", video: true, sided: false },
  { slug: "salamba-balasana", video: true, sided: false },
  { slug: "paschimottanasana", video: false, sided: false },
  { slug: "janu-sirsasana", video: false, sided: true },
  { slug: "prasarita-padottanasana", video: false, sided: false },
] as const;

test.use({ viewport: { width: 375, height: 812 } });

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

/** Players the practitioner can hear or watch as a lesson, not silent decoration. */
function audiblePlayers(page: Page): Promise<number> {
  return page.evaluate(
    () =>
      [...document.querySelectorAll<HTMLMediaElement>("video,audio")].filter(
        (media) => !media.paused && !media.muted,
      ).length,
  );
}

for (const pose of DONE) {
  test(`${pose.slug}: page and lesson hold together on a phone`, async ({ page }) => {
    await page.goto(`/asanas/${pose.slug}`);
    await page.getByTestId("path-chip-advanced").click();
    const holdLabel = await page.getByTestId("lesson-duration-label").innerText();
    await page.reload();
    await expect(page.getByTestId("lesson-variation")).toHaveText(/advanced/i);
    await expect(page.getByTestId("lesson-duration-label")).toHaveText(holdLabel);

    const badge = page.getByText("AI-generated preview", { exact: true }).filter({ visible: true });
    await expect(badge).toHaveCount(pose.video ? 1 : 0);

    if (pose.video) {
      await page.getByTestId(`pose-preview-play-${pose.slug}`).click();
      const player = page.getByTestId(`pose-preview-player-${pose.slug}`);
      const caption = page.getByTestId(`pose-preview-caption-${pose.slug}`);
      await expect(caption).toBeVisible();
      const video = (await player.locator("video").boundingBox())!;
      expect((await caption.boundingBox())!.y).toBeGreaterThanOrEqual(video.y + video.height - 1);
      await expect.poll(() => audiblePlayers(page)).toBe(1);
    } else {
      await expect(page.getByTestId(`pose-preview-play-${pose.slug}`)).toHaveCount(0);
      await expect(page.getByTestId("lesson-media-disclosure")).toContainText("no movement video");
    }

    // Starting the lesson takes over from whatever was playing.
    await page.getByTestId(`button-watch-demo-${pose.slug}`).click();
    await expect.poll(() => audiblePlayers(page)).toBeLessThanOrEqual(1);
    await page.getByTestId(`button-pause-demo-${pose.slug}`).click();

    // Cue and main controls clear the bottom nav.
    const nav = (await page.getByTestId("lesson-controls").boundingBox())!;
    expect(nav.y + nav.height).toBeLessThan(812 - 60);

    // Next then Back returns to the same instruction.
    const cue = page.getByTestId("lesson-cue");
    const first = await cue.innerText();
    await page.getByTestId("lesson-next").click();
    await expect(cue).not.toHaveText(first);
    await page.getByTestId("lesson-prev").click();
    await expect(cue).toHaveText(first);

    const phase = page.getByTestId("lesson-phase");
    const seen: string[] = [];
    for (let i = 0; i < 13; i++) {
      seen.push(await phase.innerText());
      await page.getByTestId("lesson-next").click();
    }
    const phases = seen.join(" | ");
    expect(phases).toMatch(/Hold/);
    expect(phases).toMatch(/Come out/);
    if (pose.sided) {
      expect(phases).toMatch(/right side/);
      expect(phases).toMatch(/left side/);
    }
  });
}

test("a one-sided pose practised on its own teaches both sides, second side mirrored", async ({ page }) => {
  test.setTimeout(90_000);
  await page.goto("/asanas/vrksasana");
  await page.getByTestId("path-chip-beginner").click();
  await page.locator('[data-testid="button-practice-now"], [data-testid="button-practice-now-sticky"]')
    .filter({ visible: true })
    .first()
    .click();
  await page.getByTestId("premood-skip").click();
  await expect(page.getByTestId("session-preflight")).toContainText("Beginner");
  // Flow: on-screen steps instead of the full recording, so this stays short.
  await page.getByTestId("toggle-flow").click();
  await page.getByTestId("button-begin-guided").click();

  const name = page.getByTestId("text-current-pose");
  await expect(name).toContainText("side 1");
  const mirrored = () =>
    page.getByTestId("guided-session").evaluate((root) =>
      [...root.querySelectorAll<HTMLElement>("*")].some((el) => {
        const { transform, scale } = getComputedStyle(el);
        return transform.startsWith("matrix(-1") || scale.startsWith("-1");
      }),
    );
  expect(await mirrored()).toBe(false);
  await expect(name).toContainText("side 2", { timeout: 60_000 });
  await expect.poll(mirrored).toBe(true);
});

test("Timer only holds both sides and finishes on the pose that was practised", async ({ page }) => {
  // The end-of-pose chime used to call itself, so this screen crashed the
  // moment any pose finished.
  test.setTimeout(90_000);
  await page.goto("/asanas/vrksasana");
  await page.getByTestId("path-chip-beginner").click();
  await page.getByTestId("button-practice-now-sticky").click();
  await page.getByTestId("premood-skip").click();
  await page.getByTestId("toggle-simple").click();
  await expect(page.getByTestId("queue-item-vrksasana")).toContainText("each side");
  await page.getByTestId("button-begin-session").click();
  await page.getByTestId("premood-skip").click();

  const name = page.getByTestId("text-current-pose");
  await expect(name).toContainText("side 1");
  await expect(name).toContainText("side 2", { timeout: 30_000 });
  await expect(page.getByTestId("practice-complete-headline")).toBeAttached({ timeout: 30_000 });
  await expect(page.getByTestId("practice-complete-illustration").locator("img")).toHaveAttribute("src", /vrksasana/);
});
