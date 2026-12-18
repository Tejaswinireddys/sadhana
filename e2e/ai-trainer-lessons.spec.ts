import { test, expect } from "@playwright/test";
import { LEGAL_VERSION } from "../client/src/lib/legal";
import { AI_TRAINER_LESSONS } from "../client/src/data/aiTrainerLessons";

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

const LESSONS = Object.values(AI_TRAINER_LESSONS);

test.describe("AI trainer pose lessons", () => {
  for (const lesson of LESSONS) {
    // Release hold: the clip must not be presented as a lesson. (Previously
    // this asserted a portrait video with captions on the pose page.)
    test(`${lesson.english} deep link shows no AI trainer video while held`, async ({ page }) => {
      await page.goto(`/asanas/${lesson.slug}`);
      await expect(page.getByTestId("text-asana-english")).toContainText(lesson.english);
      await expect(page.getByTestId("ai-trainer-lesson")).toHaveCount(0);
      await expect(page.getByTestId("ai-trainer-lesson-label")).toHaveCount(0);
      await expect(page.locator(`video[src="${lesson.mp4}"]`)).toHaveCount(0);
      await expect(page.getByTestId("lesson-media-disclosure")).toBeVisible();
    });

    test(`${lesson.english} media files are served with Range support`, async ({ request }) => {
      const full = await request.get(lesson.mp4);
      expect(full.status()).toBe(200);
      expect(full.headers()["content-type"] ?? "").toMatch(/video\/mp4|octet-stream/i);

      const ranged = await request.get(lesson.mp4, {
        headers: { Range: "bytes=0-1023" },
      });
      expect([200, 206]).toContain(ranged.status());
      if (ranged.status() === 206) {
        expect(ranged.headers()["content-range"] ?? "").toMatch(/^bytes 0-1023\//);
      }

      const captions = await request.get(lesson.captionsVtt);
      expect(captions.status()).toBe(200);
      const body = await captions.text();
      expect(body).toMatch(/^WEBVTT/m);

      const poster = await request.get(lesson.poster);
      expect(poster.status()).toBe(200);
    });
  }
});
