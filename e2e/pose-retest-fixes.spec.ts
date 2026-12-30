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

test("search still opens in a tab that was left open across a deploy", async ({ page }) => {
  await page.goto("/asanas");
  await expect(page.getByTestId("card-asana-tadasana")).toBeVisible();
  // A deploy renames page files, so the first request for one fails.
  let missing = true;
  await page.route(/pages\/Search\.tsx|assets\/Search-.*\.js/, (route) => {
    if (!missing) return route.continue();
    missing = false;
    return route.fulfill({ status: 404, contentType: "application/json", body: "{}" });
  });
  const input = page.getByTestId("input-sidebar-search");
  await input.fill("Standing Forward Fold");
  await input.press("Enter");
  await expect(page.getByTestId("search-result-pose-uttanasana")).toBeVisible();
  await expect(page.getByTestId("error-boundary")).toHaveCount(0);
  expect(page.url()).toContain("/search?q=Standing%20Forward%20Fold");
});

test("Back from the player opens the pose at the top; Back to the library keeps your place", async ({ page }) => {
  await page.goto("/asanas");
  const card = page.getByTestId("card-asana-savasana").getByRole("link");
  for (let i = 0; i < 12 && !(await card.count()); i++) {
    await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
    await page.waitForTimeout(150);
  }
  await card.scrollIntoViewIfNeeded();
  await page.waitForTimeout(300);
  const place = await page.evaluate(() => window.scrollY);
  expect(place).toBeGreaterThan(300);
  await card.click();
  await expect(page.getByTestId("text-asana-english")).toHaveText("Corpse Pose");

  await page.getByTestId("related-poses").scrollIntoViewIfNeeded();
  await page.evaluate(() => window.scrollTo(0, 600));
  await page.getByTestId("button-practice-now").evaluate((el: HTMLElement) => el.click());
  await expect(page).toHaveURL(/\/guided/);
  await page.goBack();
  await expect(page.getByTestId("text-asana-english")).toHaveText("Corpse Pose");
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeLessThan(8);

  await page.goBack();
  await expect(page.getByTestId("card-asana-tadasana")).toBeAttached();
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(place - 60);
});

test("the library card and the pose page agree on the hold", async ({ page }) => {
  for (const slug of ["tadasana", "vrksasana", "virabhadrasana-ii", "uttanasana"]) {
    await page.goto("/asanas");
    const card = (await page.getByTestId(`asana-hold-${slug}`).innerText()).replace(/^Hold /, "");
    await page.goto(`/asanas/${slug}`);
    await expect(page.getByTestId("pose-quick-facts")).toContainText(`Hold time ${card}`);
  }
});
