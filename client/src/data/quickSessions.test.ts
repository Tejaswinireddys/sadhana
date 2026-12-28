import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { asanaBySlug } from "./content.ts";
import { buildSessionPreflight } from "../lib/sessionPreflight.ts";
import {
  QUICK_SESSIONS,
  preSessionSummary,
  quickSessionMeta,
  sessionMinutes,
  sessionTimeLabel,
} from "./quickSessions.ts";

describe("mood-session duration on the confirm screen", () => {
  it("shows I'm tired with the same guided duration on the hub card and confirm line", () => {
    const tired = QUICK_SESSIONS.find((q) => q.id === "tired");
    assert.ok(tired);
    assert.equal(tired.poses.length, 4);
    const label = sessionTimeLabel(tired.poses);
    const minutes = sessionMinutes(tired.poses);
    assert.match(label, /\d+ min/);
    assert.equal(quickSessionMeta(tired).plannedMinutes, minutes);
    assert.equal(
      preSessionSummary({
        label: tired.label,
        poseCount: tired.poses.length,
        timeLabel: label,
      }),
      `I'm tired · 4 poses · ${label} · Learn — voice, captions, and AI trainer video when this pose has one.`,
    );
  });

  it("keeps I'm low energy at Beginner so the title matches the queue", () => {
    const low = QUICK_SESSIONS.find((q) => q.id === "low-energy");
    assert.ok(low);
    const poses = low.poses.map((p) => {
      const asana = asanaBySlug(p.slug);
      assert.ok(asana, p.slug);
      return { ...asana!, holdSeconds: p.holdSeconds };
    });
    const preflight = buildSessionPreflight({ poses });
    assert.equal(preflight.difficulty.level, "Beginner");
    assert.notEqual(preflight.intensity.level, "Strong");
  });

  it("uses the same derived minutes on every hub card and its session meta", () => {
    for (const q of QUICK_SESSIONS) {
      const minutes = sessionMinutes(q.poses);
      assert.equal(sessionTimeLabel(q.poses), `${minutes} min`, q.id);
      assert.equal(quickSessionMeta(q).plannedMinutes, minutes, q.id);
      assert.match(
        preSessionSummary({
          label: q.label,
          poseCount: q.poses.length,
          minutes,
        }),
        new RegExp(`${q.poses.length} poses · ${minutes} min`),
      );
      for (const p of q.poses) {
        assert.ok(asanaBySlug(p.slug), `${q.id} missing ${p.slug}`);
      }
    }
  });

  it("puts that summary on the guided pre-session screen", () => {
    const src = readFileSync(resolve("client/src/pages/GuidedSession.tsx"), "utf8");
    const preStart = src.slice(src.indexOf("// ---- pre-start"));
    assert.match(preStart, /preSessionSummary/);
    assert.match(preStart, /data-testid="pre-session-summary"/);
    // Derived from the queue, and from the mode it will actually be taught in —
    // a voice-off session is a third the length of the narrated one.
    assert.match(preStart, /sessionTimeLabel\(todays, instructionMode\)/);
    assert.equal(/\{todays\.length\} poses · a continuous/.test(preStart), false);
  });

  it("shows the preflight — length, level, props — before Begin", () => {
    const src = readFileSync(resolve("client/src/pages/GuidedSession.tsx"), "utf8");
    const preStart = src.slice(src.indexOf("// ---- pre-start"));
    assert.match(preStart, /<SessionPreflightCard/);
    assert.match(preStart, /preflight=\{preflight\}/);
    // The Begin button must still be on the same screen as the disclosure.
    assert.match(preStart, /data-testid="button-begin-guided"/);
  });
});
