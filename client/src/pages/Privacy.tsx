import { SupportContact } from "@/components/SupportContact";
import { ISSUE_TRACKER_URL } from "@/lib/publicConfig";
import { Link } from "wouter";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { FadeIn } from "@/components/motion";
import { LEGAL_VERSION, POLICY_UPDATED } from "@/lib/legal";
import { clearAdConsent } from "@/lib/adsense";

export default function Privacy() {
  useDocumentTitle("Privacy Policy · Sadhana");
  return (
    <FadeIn className="mx-auto max-w-2xl space-y-6 py-2">
      <header className="space-y-2">
        <p className="text-sm text-muted-foreground">
          Version {LEGAL_VERSION} · Updated {POLICY_UPDATED}
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Privacy Policy</h1>
        <p className="text-muted-foreground">
          How Sadhana collects, uses, and shares information when you practice.
          This page describes the app. It does not name a company or a data controller,
          because the repository does not publish one.
        </p>
      </header>

      <section className="space-y-3 text-sm leading-relaxed" data-testid="privacy-operator">
        <h2 className="font-serif text-xl">Who operates this server</h2>
        <p className="text-muted-foreground">
          Sadhana is an open-source wellness app. Whoever runs the server you are using
          is the operator of this deployment. Questions about your data go to{" "}
          <SupportContact />. The public project is the{" "}
          <a href={ISSUE_TRACKER_URL} className="underline underline-offset-2">
            Sadhana issue tracker
          </a>
          .
        </p>
        <p className="text-muted-foreground">
          Still missing, and only the operator can fill them in: a legal name, a postal
          address, the place where data is stored, and <code className="text-xs">SUPPORT_EMAIL</code>{" "}
          if the contact above says support is not configured. Counsel should review this
          page before a commercial launch. This text is not that review.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed text-foreground/90">
        <h2 className="font-serif text-xl">What we collect</h2>
        <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
          <li>
            <strong className="text-foreground">Guest practice:</strong> an anonymous device id
            (cookie / header) so sessions, journal entries, favorites, and preferences stay on your
            browser without an account.
          </li>
          <li>
            <strong className="text-foreground">Optional account:</strong> email, password hash,
            display name, and session tokens if you create an account.
          </li>
          <li>
            <strong className="text-foreground">Wellness inputs you choose to provide:</strong>{" "}
            practice history, mood check-ins, journal text, injury/profile preferences, pregnancy
            path selection, mobility check-ins, and children’s sticker progress.
          </li>
          <li>
            <strong className="text-foreground">Waitlists:</strong> the email you enter to join the
            Plus or teachers waitlist, used only to tell you when that opens.
          </li>
          <li>
            <strong className="text-foreground">Technical:</strong> basic request logs (method, path,
            status, duration). Sensitive fields are redacted.
          </li>
        </ul>
      </section>

      <section className="space-y-3 text-sm leading-relaxed">
        <h2 className="font-serif text-xl">How we use it</h2>
        <p className="text-muted-foreground">
          To provide practice features, sync optional accounts, personalize recommendations within
          our rule-based trainer, and keep the service reliable and secure. We do not sell personal
          data. We do not use journal or health-related text to train third-party models.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed" data-testid="privacy-ads">
        <h2 className="font-serif text-xl">Ads and cookies on the free tier</h2>
        <p className="text-muted-foreground">
          Guests and free accounts may see a small, labeled ad on Today, the class library and free
          class pages. Ads never appear during a class or guided practice, in the Kids area, or on
          sign-in, account, billing or Plus pages. Sadhana Plus members see no ads.
        </p>
        <p className="text-muted-foreground">
          Some of these ads are our own (for Sadhana Plus) and use no ad cookies. When ads are served
          by Google AdSense, Google uses cookies and similar technologies to serve and measure them.
          We ask Google for non-personalized ads unless you choose to allow personalized ads on the
          cookie notice; your choice is stored in this browser.{" "}
          <button
            type="button"
            className="min-h-11 cursor-pointer font-medium text-foreground underline underline-offset-2"
            onClick={() => clearAdConsent()}
            data-testid="privacy-ad-consent-reset"
          >
            Change my ad cookie choice
          </button>
          . We never share journal, mood or health information with ad providers. See{" "}
          <a
            href="https://policies.google.com/technologies/ads"
            className="underline underline-offset-2"
            target="_blank"
            rel="noreferrer noopener"
          >
            how Google uses information in ads
          </a>
          .
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed">
        <h2 className="font-serif text-xl">Sensitive / health-related data</h2>
        <p className="text-muted-foreground">
          Mood, injury notes, pregnancy profile, and similar inputs can be sensitive. Provide them
          only if you want Sadhana to adapt practice. See the{" "}
          <Link href="/health-disclaimer" className="underline underline-offset-2">
            health disclaimer
          </Link>
          . You can export or delete practice data anytime in Settings; signed-in users can delete
          their full account from Account.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed">
        <h2 className="font-serif text-xl">Children</h2>
        <p className="text-muted-foreground">
          The Kids section is designed for family use with a parent gate. We do not knowingly collect
          contact information from children for marketing. Parents should supervise practice and can
          clear data from Settings. See also our{" "}
          <Link href="/terms" className="underline underline-offset-2">
            Terms of Use
          </Link>
          .
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed">
        <h2 className="font-serif text-xl">Retention &amp; your rights</h2>
        <p className="text-muted-foreground">
          Guest data lives with your device identity until you clear it or the store resets. Account
          data remains until you delete the account. You may request export or deletion in-product.
          Where applicable law grants access, correction, or erasure rights, use those in-app
          controls or contact <SupportContact />.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed">
        <h2 className="font-serif text-xl">Product analytics</h2>
        <p className="text-muted-foreground">
          When an operator configures PostHog (self-hosted or EU/US cloud), Sadhana may send
          anonymous product events such as quiz steps, paywall views, practice session start/complete,
          and subscription lifecycle — never journal text, emails, passwords, or injury notes. In-app
          session analytics respect the Settings opt-in. Acquisition events on{" "}
          <Link href="/start" className="underline underline-offset-2">
            /start
          </Link>{" "}
          may be captured anonymously when PostHog is configured so operators can see per-question
          drop-off. Funnel metrics are reviewed internally; this Privacy page does not link a
          public operator dashboard.
        </p>
      </section>

      <section className="space-y-3 text-sm leading-relaxed">
        <h2 className="font-serif text-xl">Processors &amp; hosting</h2>
        <p className="text-muted-foreground">
          A deployment may run on the operator&apos;s own machine or on a host (for example
          Render) with optional Postgres (for example Supabase). The operator of this
          server chooses those subprocessors, backups, and the region data sits in.
          Optional analytics may use PostHog (self-hostable; EU cloud available).
          The app does not name which of those this deployment uses.
        </p>
      </section>

      <p className="text-xs text-muted-foreground">
        This policy is provided for transparency for an open-source wellness app. It is not legal
        advice. Operators should have counsel review before commercial launch.
      </p>
    </FadeIn>
  );
}
