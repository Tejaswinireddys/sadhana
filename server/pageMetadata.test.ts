import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { pageMetadata, publicSitemapPaths } from "./pageMetadata";

describe("page metadata and sitemap", () => {
  it("gives account, plus and start their own titles", () => {
    assert.equal(pageMetadata("/account")?.title, "Account · Sadhana");
    assert.equal(pageMetadata("/plus")?.title, "Sadhana Plus · Plans");
    assert.equal(pageMetadata("/start")?.title, "Find your plan · Sadhana");
  });

  it("omits /welcome from the sitemap because its canonical is /", () => {
    const paths = publicSitemapPaths();
    assert.ok(paths.includes("/"));
    assert.ok(paths.includes("/kids"));
    assert.equal(paths.includes("/welcome"), false);
  });
});
