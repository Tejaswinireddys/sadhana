import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadPage, type StaleBuildEnv } from "./lazyPage.ts";

function fakeEnv(over: Partial<StaleBuildEnv> = {}) {
  const state = { stored: null as string | null, reloads: 0 };
  const env = (): StaleBuildEnv => ({
    online: true,
    now: 1_000_000,
    read: () => state.stored,
    write: (value) => {
      state.stored = value;
    },
    reload: () => {
      state.reloads += 1;
    },
    ...over,
  });
  return { state, env };
}
const missing = () => Promise.reject(new Error("Failed to fetch dynamically imported module"));
const settled = (p: Promise<unknown>) =>
  Promise.race([
    p.then(() => "loaded", () => "failed"),
    new Promise((resolve) => setTimeout(() => resolve("waiting"), 20)),
  ]);

describe("loadPage", () => {
  it("returns the page without reloading when it loads", async () => {
    const { state, env } = fakeEnv();
    assert.equal(await loadPage(async () => "page", env), "page");
    assert.equal(state.reloads, 0);
  });

  it("reloads once when a deploy has replaced the file, showing the loading state meanwhile", async () => {
    const { state, env } = fakeEnv();
    assert.equal(await settled(loadPage(missing, env)), "waiting");
    assert.equal(state.reloads, 1);
  });

  it("does not loop when the file is really missing", async () => {
    const { state, env } = fakeEnv();
    await settled(loadPage(missing, env));
    assert.equal(await settled(loadPage(missing, env)), "failed");
    assert.equal(state.reloads, 1);
  });

  it("recovers again from a later deploy", async () => {
    const { state, env } = fakeEnv();
    state.stored = String(1_000_000 - 61_000);
    assert.equal(await settled(loadPage(missing, env)), "waiting");
    assert.equal(state.reloads, 1);
  });

  it("does not reload offline or without storage", async () => {
    const offline = fakeEnv({ online: false });
    assert.equal(await settled(loadPage(missing, offline.env)), "failed");
    assert.equal(offline.state.reloads, 0);
    const blocked = fakeEnv({
      write: () => {
        throw new Error("denied");
      },
    });
    assert.equal(await settled(loadPage(missing, blocked.env)), "failed");
    assert.equal(blocked.state.reloads, 0);
  });
});
