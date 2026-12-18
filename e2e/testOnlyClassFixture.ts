/**
 * TEST-ONLY class playback fixture for player-mechanics specs (controls,
 * captions, resume, progress, ad placement).
 *
 * Why: the server is fail-closed — no class plays without a human approval in
 * shared/classVideoApprovals.ts, and that list is empty. Specs that test what
 * the player *does* still need a player on the page. This intercepts the class
 * detail response **in the browser only** and adds a playback id that is not
 * a real asset. Mux / Litix hosts are aborted, so no footage — test clip or
 * otherwise — is ever fetched. The server, its data and its gate are untouched.
 *
 * Never import this outside e2e/. The fail-closed behaviour of the real API is
 * covered, unmocked, by class-video-hold.spec.ts.
 */
import type { Page } from "@playwright/test";

/**
 * Not a Mux asset. Any request built from it is aborted below. Alphanumeric
 * only, like a real playback id, so URL-shape assertions still apply to it.
 */
export const TEST_ONLY_FIXTURE_PLAYBACK_ID = "e2eTestOnlyFixtureNotAVideo";

const THIRD_PARTY_MEDIA = /^https:\/\/([a-z0-9-]+\.)*(mux\.com|litix\.io|gstatic\.com)\//;

export async function serveTestOnlyPlayableClass(
  page: Page,
  slug: string,
  opts: { chapters?: Array<{ startSec: number; title: string; poseSlug?: string }> } = {},
): Promise<void> {
  await page.route(THIRD_PARTY_MEDIA, (route) => route.abort());
  await page.route(new RegExp(`/api/classes/${slug}$`), async (route) => {
    if (route.request().method() !== "GET") return route.fallback();
    const response = await route.fetch();
    const body = await response.json();
    body.class = {
      ...body.class,
      playback: { provider: "mux", policy: "public", playbackId: TEST_ONLY_FIXTURE_PLAYBACK_ID },
      noApprovedVideo: false,
      ...(opts.chapters ? { chapters: opts.chapters } : {}),
    };
    await route.fulfill({ response, json: body });
  });
}
