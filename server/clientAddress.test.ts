import { test } from "node:test";
import assert from "node:assert/strict";
import { isPublicIp, normalizeIp, resolveClientIp } from "./clientAddress";

test("normalizes mapped, bracketed and port-bearing addresses", () => {
  assert.equal(normalizeIp(" 203.0.113.9 "), "203.0.113.9");
  assert.equal(normalizeIp("203.0.113.9:443"), "203.0.113.9");
  assert.equal(normalizeIp("[2001:db8::1]:443"), "2001:db8::1");
  assert.equal(normalizeIp("::ffff:8.8.8.8"), "8.8.8.8");
  assert.equal(normalizeIp("::ffff:127.0.0.1"), "127.0.0.1");
  assert.equal(normalizeIp("fe80::1%eth0"), "fe80::1");
  assert.equal(normalizeIp("1.2.3.4, 5.6.7.8"), null);
  assert.equal(normalizeIp("not-an-ip"), null);
  assert.equal(normalizeIp(""), null);
});

test("treats private, loopback, link-local and shared ranges as not public", () => {
  for (const ip of ["8.8.8.8", "203.0.113.44", "172.15.0.1", "172.32.0.1", "100.128.0.1", "1.2.3.4", "2001:4860:4860::8888"]) {
    assert.equal(isPublicIp(ip), true, ip);
  }
  for (const ip of [
    "0.1.2.3",
    "10.1.2.3",
    "100.64.0.1",
    "100.127.255.255",
    "127.0.0.1",
    "169.254.1.1",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.0.1",
    "224.0.0.1",
    "240.0.0.1",
    "255.255.255.255",
    "::1",
    "::",
    "fc00::1",
    "fd12::1",
    "fe80::1",
    "ff02::1",
  ]) {
    assert.equal(isPublicIp(ip), false, ip);
  }
});

test("on Render only a single public CF-Connecting-IP is the client", () => {
  const base = { behindRender: true, socketAddress: "10.0.0.4" };
  assert.equal(resolveClientIp({ ...base, cfConnectingIp: "203.0.113.9" }), "203.0.113.9");
  assert.equal(resolveClientIp({ ...base, cfConnectingIp: "::ffff:203.0.113.9" }), "203.0.113.9");
  // A list is what a caller forges in X-Forwarded-For. Do not take the first entry.
  assert.equal(resolveClientIp({ ...base, cfConnectingIp: "8.8.8.8, 203.0.113.9" }), null);
  assert.equal(resolveClientIp({ ...base, cfConnectingIp: "10.1.2.3" }), null);
  assert.equal(resolveClientIp({ ...base, cfConnectingIp: "127.0.0.1" }), null);
  assert.equal(resolveClientIp({ ...base }), null);
});

test("off Render, proxy headers are ignored and only a public socket address counts", () => {
  assert.equal(
    resolveClientIp({ behindRender: false, cfConnectingIp: "203.0.113.9", socketAddress: "127.0.0.1" }),
    null,
  );
  assert.equal(
    resolveClientIp({ behindRender: false, cfConnectingIp: "203.0.113.9", socketAddress: "8.8.8.8" }),
    "8.8.8.8",
  );
  assert.equal(resolveClientIp({ behindRender: false, socketAddress: "10.1.2.3" }), null);
});
