/**
 * Unmocked: the real server and pages keep unapproved media off screen.
 * No page.route on app APIs here — only third-party media hosts are aborted,
 * so a regression that re-enabled playback would show up as a request or a
 * player, never as footage.
 */
import { test, expect } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";
import { AI_TRAINER_LESSON_SLUGS, AI_TRAINER_LESSONS } from "../client/src/data/aiTrainerLessons";

const MUX_TEST_CLIP = "EcHgOK9coz5K4rjSwOkoE7Y7O01201YMIC200RI6lNxnhs";
const PLACEHOLDER_CLASSES = [
  "gentle-morning-wake-up",
  "desk-back-relief",
  "unwind-before-sleep",
  "steady-strength-flow",
  "deep-hamstring-release",
  "full-practice-stress-reset",
];

test.beforeEach(async ({ page }) => {
  await page.addInitScript((version) => {
    localStorage.setItem("sadhana.legalAck", JSON.stringify({ version, acceptedAt: new Date().toISOString() }));
    localStorage.setItem("sadhana.welcome.seen", "1");
    localStorage.setItem("sadhana.onboarding.done", "1");
  }, LEGAL_VERSION);
  await page.route(/^https:\/\/([a-z0-9-]+\.)*(mux\.com|litix\.io|gstatic\.com)\//, (route) => route.abort());
});

test("the real class API returns no playback, test-clip id or chapters for any class", async ({ page }) => {
  for (const slug of PLACEHOLDER_CLASSES) {
    const res = await page.request.get(`/api/classes/${slug}`);
    const text = await res.text();
    const c = JSON.parse(text).class;
    expect(c.playback, slug).toBeNull();
    expect(c.noApprovedVideo, slug).toBe(true);
    expect(c.chapters, slug).toEqual([]);
    expect(text, slug).not.toContain(MUX_TEST_CLIP);
    expect(c.description, slug).not.toMatch(/Mux's public test clip/);
  }
  const list = await (await page.request.get("/api/classes?pageSize=50")).text();
  expect(list).not.toContain(MUX_TEST_CLIP);
  expect(JSON.parse(list).items.filter((c: { playback: unknown }) => c.playback)).toEqual([]);
});

for (const slug of ["gentle-morning-wake-up", "desk-back-relief"]) {
  test(`/classes/${slug} shows the neutral no-video state and no player`, async ({ page }) => {
    await page.goto(`/classes/${slug}`);
    await expect(page.getByTestId("class-player-no-approved-video")).toContainText("No approved class video is available yet.");
    await expect(page.locator("mux-player")).toHaveCount(0);
  });
}

test("held AI trainer clips appear on no pose page, while files stay on disk", async ({ page }) => {
  expect(AI_TRAINER_LESSON_SLUGS.length).toBe(3);
  for (const slug of AI_TRAINER_LESSON_SLUGS) {
    await page.goto(`/asanas/${slug}`);
    await expect(page.getByTestId("text-asana-english")).toBeVisible();
    await expect(page.getByTestId("ai-trainer-lesson")).toHaveCount(0);
    await expect(page.locator(`video[src*="/videos/ai-trainer/"]`)).toHaveCount(0);
    await expect(page.getByTestId("lesson-media-disclosure")).toBeVisible();
    expect(AI_TRAINER_LESSONS[slug]).toBeTruthy();
  }
});
