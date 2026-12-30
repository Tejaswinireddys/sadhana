/**
 * Guards the registration + email verification UX contract.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { defaultPoseLevel, poseLevelFromExperience } from "./localPrefs.ts";

describe("registration + email verification contract", () => {
  it("exposes confirm-password signup fields and a verify route", () => {
    const account = readFileSync(resolve("client/src/pages/Account.tsx"), "utf8");
    assert.match(account, /data-testid="signup-confirm"/);
    assert.match(account, /credentialsSchema/);
    assert.match(account, /needsVerification/);
    assert.match(account, /data-testid="signin-resend"/);
    assert.match(account, /\/verify/);
    assert.match(account, /EmailVerifyBanner/);
    const home = readFileSync(resolve("client/src/pages/Home.tsx"), "utf8");
    assert.match(home, /EmailVerifyBanner/);
    const banner = readFileSync(resolve("client/src/components/EmailVerifyBanner.tsx"), "utf8");
    assert.match(banner, /data-testid="email-verify-banner"/);
    assert.match(banner, /email-verify-banner-resend/);

    const app = readFileSync(resolve("client/src/App.tsx"), "utf8");
    assert.match(app, /path="\/verify"/);
    assert.match(app, /"\/verify"/);

    const verify = readFileSync(resolve("client/src/pages/VerifyEmail.tsx"), "utf8");
    assert.match(verify, /data-testid="verify-submit"/);
    assert.match(verify, /data-testid="verify-resend"/);
    assert.match(verify, /data-testid="verify-didnt-get-email"/);
    assert.match(verify, /get\("sent"\) === "0"/);
    assert.match(account, /q\.set\("sent", "0"\)/);
    assert.equal(/set EMAIL_FROM to an address/.test(account), false);
    assert.equal(/set EMAIL_FROM to an address/.test(verify), false);
  });

  it("gates login until emailVerified and issues verify tokens on signup", () => {
    const routes = readFileSync(resolve("server/routes.ts"), "utf8");
    assert.match(routes, /\/api\/auth\/verify-email/);
    assert.match(routes, /\/api\/auth\/resend-verification/);
    assert.match(routes, /needsVerification:\s*true/);
    // Login is gated on verification — but only where a verification email
    // could actually have been sent. Demanding it on a deployment with no mail
    // transport locked every account out of a door that has no key.
    assert.match(routes, /if\s*\(!user\.emailVerified\s*&&\s*requireEmailVerification\(\)\)/);
    assert.match(routes, /requireEmailVerification/);
    const emailMod = readFileSync(resolve("server/email.ts"), "utf8");
    assert.match(emailMod, /REQUIRE_EMAIL_VERIFICATION/);
    assert.match(emailMod, /export function requireEmailVerification/);
    // The flag itself must stay honest: nothing may mark an address verified
    // just because no email could be sent to it.
    assert.equal(
      /markEmailVerified\(user\.id\);\s*\n\s*const recoveryCode/.test(routes),
      false,
      "signup marked an unproven address as verified",
    );
    assert.match(routes, /MAIL_COULD_NOT_SEND/);
    assert.match(routes, /MAIL_NOT_DELIVERABLE/);
    assert.match(routes, /if \(!emailReallyDeliverable\(\)\)/);
    assert.equal(/set EMAIL_FROM to an address/.test(routes), false);
    const forgot = routes.slice(routes.indexOf('app.post("/api/auth/forgot-password"'));
    assert.ok(
      forgot.indexOf("emailConfigWarning()") < forgot.indexOf("getUserByEmail"),
      "a known-bad mail setup must answer before looking up the address",
    );
    assert.match(routes, /sendVerificationEmail/);
    assert.match(routes, /sendWelcomeEmail/);
    assert.match(routes, /sendPasswordChangedEmail/);
    assert.match(routes, /sendAccountDeletedEmail/);
  });

  it("ships billing email notifications for subscribe/cancel/renewal/payment failure", () => {
    const billing = readFileSync(resolve("server/billing.ts"), "utf8");
    assert.match(billing, /sendSubscriptionStartedEmail/);
    assert.match(billing, /sendCancelConfirmationEmail/);
    assert.match(billing, /sendRenewalReminderEmail/);
    assert.match(billing, /sendPaymentFailedEmail/);
    assert.match(billing, /dispatchRenewalReminders/);
  });

  it("surfaces a recovery code on create and prefers recovery on Reset when email is off", () => {
    const account = readFileSync(resolve("client/src/pages/Account.tsx"), "utf8");
    assert.match(account, /data-testid="recovery-code-panel"/);
    assert.match(account, /data-testid="recovery-code-value"/);
    assert.match(account, /result\.recoveryCode/);
    // Undeliverable mail (none configured, or a From address that will not
    // arrive) uses the recovery form. A provider that merely looks configured
    // is not enough.
    assert.match(account, /mailStatus != null && !emailDeliverable/);
    assert.match(account, /data-testid="reset-help-link"/);
    assert.doesNotMatch(
      account,
      /Email is unavailable/,
      "Reset must not lead with a dead email CTA when mail is off",
    );
    const help = readFileSync(resolve("client/src/pages/Help.tsx"), "utf8");
    assert.match(help, /RESEND_API_KEY/);
    assert.match(help, /EMAIL_WEBHOOK_URL/);
    assert.match(help, /recovery code/);
  });
});

describe("pose-detail path from onboarding experience", () => {
  it("maps Brand new to beginner and defaults unset experience from catalog difficulty", () => {
    assert.equal(poseLevelFromExperience("new"), "beginner");
    assert.equal(poseLevelFromExperience("some"), "intermediate");
    assert.equal(poseLevelFromExperience("regular"), "advanced");
    assert.equal(defaultPoseLevel(null, "Beginner"), "beginner");
    assert.equal(defaultPoseLevel(undefined, "Intermediate"), "intermediate");
    assert.equal(defaultPoseLevel("some", "Beginner"), "intermediate");
    const detail = readFileSync(resolve("client/src/pages/AsanaDetail.tsx"), "utf8");
    assert.match(detail, /openingPoseLevel\(asana\)/);
    const prefs = readFileSync(resolve("client/src/lib/poseLevelPrefs.ts"), "utf8");
    assert.match(prefs, /defaultPoseLevel\(readString\(KEYS\.experienceLevel\), asana\.difficulty\)/);
  });
});
