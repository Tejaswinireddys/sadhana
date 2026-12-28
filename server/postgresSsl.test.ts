import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { postgresPoolConfig } from "./storage";

describe("postgresPoolConfig", () => {
  it("verifies TLS for a hosted Neon URL and strips sslmode so pg cannot override it", () => {
    const cfg = postgresPoolConfig(
      "postgres://user:pass@ep-example.neon.tech/neondb?sslmode=require&channel_binding=require",
    );
    assert.equal(cfg.ssl && cfg.ssl.rejectUnauthorized, true);
    assert.doesNotMatch(cfg.connectionString, /sslmode=/);
    assert.match(cfg.connectionString, /channel_binding=require/);
  });

  it("leaves local Postgres without TLS", () => {
    const cfg = postgresPoolConfig("postgresql://billing_test:billing_test@127.0.0.1:5432/billing_test");
    assert.equal(cfg.ssl, false);
  });

  it("honours sslmode=disable", () => {
    const cfg = postgresPoolConfig("postgres://user:pass@db.example/neondb?sslmode=disable");
    assert.equal(cfg.ssl, false);
  });
});
