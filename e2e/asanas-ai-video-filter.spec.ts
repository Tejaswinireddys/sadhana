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

// The v3 AI trainer clips are on release hold (AI_TRAINER_RELEASE_HOLD), so
// no pose is teachable with AI video: the filter and badges must not offer
// one, and a remembered ?ai=1 must not empty the library.
test("while AI trainer clips are held, no pose card shows an AI video badge", async ({ page }) => {
  await page.goto("/asanas");
  await expect(page.getByTestId("chip-pose-count")).toBeVisible();
  for (const slug of AI_TRAINER_LESSON_SLUGS) {
    await expect(page.getByTestId(`badge-ai-video-${slug}`)).toHaveCount(0);
  }
});

test("while held, the With AI video filter is not offered and ?ai=1 shows the whole library", async ({ page }) => {
  await page.goto("/asanas");
  await expect(page.getByTestId("chip-pose-count")).toBeVisible();
  await expect(page.getByTestId("filter-ai-video")).toHaveCount(0);

  await page.goto("/asanas?ai=1");
  await expect(page.getByTestId("chip-pose-count")).toContainText("Showing all");
  await expect(page.getByTestId("filter-ai-video")).toHaveCount(0);
});
