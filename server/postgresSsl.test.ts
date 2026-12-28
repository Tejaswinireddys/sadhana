import { afterEach, beforeEach, describe, it } from "node:test";
import assert from "node:assert/strict";
import { postgresPoolConfig } from "./storage";

const HOSTED_URL =
  "postgres://user:pass@ep-example.neon.tech/neondb?sslmode=require&channel_binding=require";
const SAMPLE_CA = "-----BEGIN CERTIFICATE-----\nMIIB\n-----END CERTIFICATE-----";

const TLS_ENV_KEYS = ["DATABASE_CA_CERT", "DATABASE_SSL_REJECT_UNAUTHORIZED"] as const;

function snapshotTlsEnv(): Record<(typeof TLS_ENV_KEYS)[number], string | undefined> {
  return {
    DATABASE_CA_CERT: process.env.DATABASE_CA_CERT,
    DATABASE_SSL_REJECT_UNAUTHORIZED: process.env.DATABASE_SSL_REJECT_UNAUTHORIZED,
  };
}

function restoreTlsEnv(previous: Record<(typeof TLS_ENV_KEYS)[number], string | undefined>) {
  for (const key of TLS_ENV_KEYS) {
    const value = previous[key];
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}

function clearTlsEnv() {
  delete process.env.DATABASE_CA_CERT;
  delete process.env.DATABASE_SSL_REJECT_UNAUTHORIZED;
}

describe("postgresPoolConfig", () => {
  let previousTlsEnv: ReturnType<typeof snapshotTlsEnv>;

  beforeEach(() => {
    previousTlsEnv = snapshotTlsEnv();
    clearTlsEnv();
  });

  afterEach(() => {
    restoreTlsEnv(previousTlsEnv);
  });

  it("enables TLS for a hosted URL and defaults rejectUnauthorized to false", () => {
    const cfg = postgresPoolConfig(HOSTED_URL);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
    assert.doesNotMatch(cfg.connectionString, /sslmode=/);
    assert.match(cfg.connectionString, /channel_binding=require/);
  });

  it("verifies TLS when DATABASE_CA_CERT is provided", () => {
    process.env.DATABASE_CA_CERT = SAMPLE_CA;
    const cfg = postgresPoolConfig(HOSTED_URL);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: true, ca: SAMPLE_CA });
  });

  it("verifies TLS when DATABASE_SSL_REJECT_UNAUTHORIZED=true", () => {
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = "true";
    const cfg = postgresPoolConfig(HOSTED_URL);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: true });
  });

  it("verifies TLS with the CA cert when both DATABASE_CA_CERT and rejectUnauthorized=true are set", () => {
    process.env.DATABASE_CA_CERT = SAMPLE_CA;
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = "true";
    const cfg = postgresPoolConfig(HOSTED_URL);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: true, ca: SAMPLE_CA });
  });

  it("honours DATABASE_SSL_REJECT_UNAUTHORIZED=false even when a CA cert is set", () => {
    process.env.DATABASE_CA_CERT = SAMPLE_CA;
    process.env.DATABASE_SSL_REJECT_UNAUTHORIZED = "false";
    const cfg = postgresPoolConfig(HOSTED_URL);
    assert.deepEqual(cfg.ssl, { rejectUnauthorized: false });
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
