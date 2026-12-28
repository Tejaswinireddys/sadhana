# Sadhana — a calm, guided yoga practice

A free, open-source yoga practice app with illustrated poses, guided voice
sessions, pathway programs, a kids section with story-based poses, and a
custom sequence builder.

**Live app:** https://sadhana-ou9m.onrender.com

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy?repo=https://github.com/Tejaswinireddys/sadhana)


![Sadhana screenshot](./docs/qa/qa4-home-hero.png)

---

## What's inside

- **207 illustrated poses**, each with:
  - a warm illustrated instructor (consistent character across every pose)
  - calm female voice narration (pre-generated, no runtime AI cost)
  - Beginner / Intermediate / Advanced variations with props and cues
  - a "You'll feel this in…" stretch-zone callout
  - contraindications grouped as _avoid / modify / caution_
  - personal notes you can save per pose

- **Yoga Trainer**: answer four quick questions about body, energy, time, and
  need — get a personalized sequence that opens straight into a guided session

- **6 quick flows** for common needs: Morning Wake-Up, Desk Break, Neck &
  Shoulders, Post-Run, Sleep Wind-Down, Core Strong

- **7 sequenced flows**: Sun Salutation A, Sun Salutation B, Moon Salutation,
  Goddess Rising, Hormone Harmony, Moon Cycle Ease, Sacred Feminine Strength

- **4 seven-day challenges**: Hip Opening, Morning Ritual, Sleep Wind-Down,
  Backbend Journey — each with a day-grid tracker

- **Multi-week programs**: a 60-day daily plan toward full front splits with
  mobility check-ins and a journey grid, plus weekly Wheel Backbend and
  Full Forward Fold programs

- **Guided sessions**: a full-screen player that runs any flow with
  synchronized voice, illustrated pose, countdown timer, step captions,
  and automatic pose-to-pose transitions

- **Kids section**: 40 story-based poses ("The Friendly Snake", "The Tall Oak
  Tree", "The Pink Flamingo"…), 4 breathing games (Balloon, Bunny, Bumblebee, Pinwheel), and a
  sticker collection. Parent-gated with a simple math question. Plus **For Men**, **For Women**, and **Pregnancy** practice profiles.

- **Six breathing techniques** with animated visualizers: Box, 4-7-8, Ujjayi,
  Nadi Shodhana, Bhramari, Kapalabhati

- **Optional accounts**: practise as a guest (everything stays on the device)
  or create a free account to sync streaks, journal, and saved sequences across
  browsers — guest practice moves into the account when you sign up

- **Practice tracking**: streaks, longest streak, total minutes, a 12-week
  heatmap, milestone celebrations (7, 30, 100 days…), mood check-ins before
  and after every session

- **Journal**: mood-tagged entries with search & filter, auto-created from
  every completed session

- **65 affirmations** organized around calm, strength, motherhood, clarity,
  self-love, and sleep

- **Custom sequence builder** — create and save your own flows from the
  full pose library and run them in guided mode

- **Global search** across every pose, breathing technique, pathway, and
  affirmation, with English + Sanskrit + forgiving fuzzy match

## Stack

- **Frontend** — React + Vite, Tailwind, shadcn/ui, wouter, TanStack Query
- **Backend** — Node + Express, Drizzle ORM, Postgres
- **Assets** — hand-composed pose illustrations and pre-generated voice
  narrations shipped as static files
- **Deployed on** — [Render](https://render.com) (web service, **Starter / always-on**) +
  [Supabase](https://supabase.com) (Postgres). The web service must not use Render's
  free tier: free instances sleep and first visitors see hosting logs instead of the app.

## Run locally

```bash
git clone https://github.com/Tejaswinireddys/sadhana.git
cd sadhana
npm install
cp .env.example .env
# optional: set DATABASE_URL for Postgres. If unset, an in-memory store is used.
npm run dev
```

Then open http://localhost:5000

Practice data is scoped per browser via an anonymous device id (`X-Device-Id`).
Signing in switches that scope to the account, and the practice already on the
device is carried over. Refreshing mid-session restores your queued poses and
progress.

First-run onboarding, Settings (export/import, reminders, wipe), and an offline
banner are included. Pathway week progress advances only when sessions are logged.

## Deploy your own copy

The app is set up for one-click deploy on Render.

1. Fork this repo.
2. Create a free Postgres database (Supabase or Neon both work). Copy its
   connection string.
3. On [Render](https://render.com), click **New → Blueprint** and point it at
   your fork. Render will read `render.yaml` and provision the web service.
4. When prompted, set the `DATABASE_URL` environment variable to your
   Postgres connection string. Hosted Postgres uses TLS. The default does
   not reject a self-signed certificate chain, so Render can boot without
   an extra env var. Set `DATABASE_CA_CERT` (or
   `DATABASE_SSL_REJECT_UNAUTHORIZED=true`) when you want strict
   certificate verification.
5. First boot creates all tables automatically.

The Blueprint in `render.yaml` requests Render **Starter** so the instance stays
warm. Confirm that plan in the Render dashboard after deploy — a free instance
sleeps after about 15 minutes without traffic, and the first visit then waits
on Render's own "Application loading" screen for up to a minute before any
HTML arrives. The app cannot draw a page during that wait. Once the process
answers, the shell shows a short loading state until React mounts.

**Before sharing the product publicly, the web service must be paid /
always-on.** A free instance that you must keep is less bad if something pings
it every 10 minutes: `GET /ping` is a liveness check (200 as soon as the port
is bound, no database), and `GET /healthz` is the readiness check Render should
use (200 only after startup and a successful database ping; 503 while starting
or if the database is down). A ping does not replace a paid plan: free-tier
spin-down, the 512 MB limit, and cold starts remain.

Attach a custom domain via `PUBLIC_APP_URL` (the default `*.onrender.com` URL
is fine for demos only). With `PUBLIC_APP_URL` set, OG tags, canonical URLs,
and `/robots.txt` rewrite automatically at serve time.

For error monitoring set `SENTRY_DSN` (server) and `VITE_SENTRY_DSN` (browser).
Regenerate pose WebP siblings with `npm run gen:pose-webp` after adding PNGs.

### Email verification and password reset

Signup asks people to verify their email only when a mail transport is
configured. Without one, signup signs them in and shows a one-time recovery
code instead. Set these on Render (**Environment**), then redeploy. Do not
commit secrets. Precedence: **SMTP/Gmail → Resend → webhook**.

| Variable | Purpose |
| --- | --- |
| `GMAIL_USER` / `GMAIL_APP_PASSWORD` | Gmail shortcut (no custom domain). Implies `smtp.gmail.com:465` TLS. Create an [App Password](https://myaccount.google.com/apppasswords) after turning on 2-Step Verification. ~500 messages/day. |
| `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` / `SMTP_USER` / `SMTP_PASS` | Generic SMTP. Port defaults to `465`; `SMTP_SECURE` defaults to true when the port is 465. |
| `RESEND_API_KEY` | Resend API key (needs a domain verified in Resend). |
| `EMAIL_FROM` | Optional From. With Gmail/SMTP unset, defaults to `Sadhana <GMAIL_USER>` / `Sadhana <SMTP_USER>`. With Resend alone, use an address on a **verified domain** — the default `onboarding@resend.dev` only delivers to the Resend account owner. |
| `EMAIL_WEBHOOK_URL` | Optional alternative: `POST {to, from, subject, text, html, kind}`. |
| `PUBLIC_APP_URL` | Origin written into verification and reset links (e.g. `https://sadhana-ou9m.onrender.com` until a custom domain exists). |

Boot logs a warning when Resend is the active transport but `EMAIL_FROM` cannot
deliver; that warning is skipped when SMTP/Gmail is configured. Signup tells
the person when the send failed (`emailSent: false`) instead of saying to check
an inbox that will stay empty. Sign-in and `/verify` both have **Resend
verification email** (works for SMTP errors too). Password reset uses the same
transport and the same failure log. Details: `docs/account-recovery-config.md`.
Confirm with `GET /api/auth/mail-status` →
`{"emailEnabled": true, "provider": "smtp"}` (or `resend` / `webhook`) and a
real inbox, not only the flag.

### Web Push reminders: VAPID keys

Closed-tab reminders use Web Push, which needs a VAPID key pair. A browser's
subscription is bound to the public key it subscribed with, so the pair has to
stay the same across restarts and deploys.

1. Generate a pair once:

   ```bash
   npm run gen:vapid-keys
   ```

   It prints the keys to your terminal and writes nothing to disk.
2. Set exactly the two variables it prints on the server — on Render:
   **Dashboard → your service → Environment** — then redeploy:

   ```
   VAPID_PUBLIC_KEY=…
   VAPID_PRIVATE_KEY=…
   ```

   `VAPID_SUBJECT` (a `mailto:` address or `https://` URL push services can
   contact) is optional.
3. Confirm in the deploy log: `[push] Web Push enabled with the configured VAPID keys`.

What happens without them:

| Environment | Keys | Result |
| --- | --- | --- |
| Production | both set and valid | Push on. |
| Production | missing | Push **off**; the log says `[push] Web Push is DISABLED: …`. The rest of the app runs normally, `GET /api/push/vapid-public-key` returns `{ "enabled": false }`, and Settings tells people push is not set up. Temporary keys are never generated. |
| Development / tests | missing | A temporary pair per run, so nothing needs setting up locally. |
| Any | only one set, or malformed | Push off, with the reason in the log. |

Keep `VAPID_PRIVATE_KEY` out of the repository, issues and any `VITE_*` variable
— for local use put it in the git-ignored `.env`. Do not rotate the pair
casually: changing either key invalidates every existing subscription, and each
person has to turn reminders on again. Subscriptions made while the server was
running on temporary keys are already invalid for the same reason.

### Privacy / account controls

- Signed-in users can **delete their account** (password confirm) from Account —
  this clears `user:<id>` practice data and the auth row.
- Guests and accounts can **export a JSON backup** and **wipe device data** from
  Settings / Account (`GET /api/account/export`, `DELETE /api/account/data`).

### Security notes (guest identity)

Guest practice is keyed by a server-signed device cookie. A bare UUID in
`X-Device-Id` is not enough to read another browser’s journal — see
`server/owner.ts`. Auth and write APIs are rate-limited (`server/security.ts`).

## Content credits

- Pose illustrations and voice narrations were composed for this project.
- Yoga instruction is drawn from traditional Hatha, Ashtanga, and modern
  therapeutic lineages. See individual pose descriptions for details.
- All content in this repository is licensed under MIT (see below); please
  practice with awareness of your own body and consult a certified teacher
  or medical professional for anything beyond a personal home practice.

## Design system & product video

- Preview UI tokens and states at `/#/design-system` (also linked from Settings).
- Product overview demo video: [`docs/product-videos.md`](docs/product-videos.md) (wired on the landing page).
- Landing hero 3D approach: [`docs/hero-3d.md`](docs/hero-3d.md).
- Logic surfaces that must stay stable: [`docs/architecture-invariants.md`](docs/architecture-invariants.md).

## Contributing

Issues and pull requests are welcome. If you'd like to add a pose, a new
flow, or a new pathway, follow the pattern in `client/src/data/content.ts`.

## License

MIT — see `LICENSE`.


## Stripe Plus subscriptions

Plus Checkout requires a signed-in account. Guests and new accounts remain
`free`; a verified webhook sets `users.plan` to `plus`.

### Test or live: `STRIPE_MODE`

`STRIPE_MODE` picks which Stripe account mode the server uses. It is `test`
unless set to exactly `live`. The mode decides which set of variables is read,
and it is also a guard: a secret key, price, customer, subscription or webhook
event from the *other* mode is refused, so a test key in live mode (or a live
key in test mode) leaves billing off rather than charging anyone.

| Value | Test mode (`STRIPE_MODE` unset or `test`) | Live mode (`STRIPE_MODE=live`) |
| --- | --- | --- |
| Secret key | `STRIPE_TEST_SECRET_KEY`, else `STRIPE_SECRET_KEY` (`sk_test_…`/`rk_test_…`) | `STRIPE_LIVE_SECRET_KEY` (`sk_live_…`/`rk_live_…`) |
| Publishable key | `STRIPE_TEST_PUBLISHABLE_KEY`, else `STRIPE_PUBLISHABLE_KEY` (`pk_test_…`) | `STRIPE_LIVE_PUBLISHABLE_KEY` (`pk_live_…`) |
| Webhook signing secret | `STRIPE_TEST_WEBHOOK_SECRET`, else `STRIPE_WEBHOOK_SECRET` | `STRIPE_LIVE_WEBHOOK_SECRET` (`whsec_…`) |
| Monthly Plus price | `STRIPE_TEST_PRICE_MONTHLY`, else `STRIPE_PRICE_MONTHLY`, else `STRIPE_PRICE_PLUS_MONTHLY` | `STRIPE_LIVE_PRICE_MONTHLY` (`price_…`) |
| Yearly Plus price | `STRIPE_TEST_PRICE_YEARLY`, else `STRIPE_PRICE_YEARLY`, else `STRIPE_PRICE_PLUS_YEARLY` | `STRIPE_LIVE_PRICE_YEARLY` (`price_…`) |

- **Test mode is unchanged.** The unprefixed names every existing setup uses
  keep working; the `STRIPE_TEST_*` names take precedence when both are set.
  A missing or non-test key just leaves billing off, as before.
- **Live mode never reads the unprefixed names** (they hold test values) and
  **refuses to start** unless all five `STRIPE_LIVE_*` values are set and each
  has its live form. It prints every problem at once and exits, for example:

  ```text
  [billing] Stripe configuration is invalid (STRIPE_MODE=live). The server will not start:
    - STRIPE_LIVE_WEBHOOK_SECRET is missing
    - STRIPE_LIVE_PRICE_YEARLY is missing
  ```

  Any `STRIPE_MODE` other than `test` or `live` also stops startup.
- `BILLING_ENABLED=true` is still required in either mode.
- Set **`BILLING_CANCEL_TOKEN_SECRET`** before switching modes. Without it,
  one-click cancel links in emails are signed with the webhook secret, which
  changes with the mode, so links already sent would stop working.
- The publishable key is checked at startup but not used by the client yet:
  Checkout is a server-created redirect.
- The app's wording follows the mode: "Stripe test mode only — no live
  payments" and the test-card hints appear only in test mode.

### Going live

To flip this deployment to live charges (Render env vars + Stripe Dashboard
steps, webhook URL `https://sadhana-ou9m.onrender.com/api/billing/webhook`),
follow **[`docs/STRIPE_GO_LIVE.md`](docs/STRIPE_GO_LIVE.md)**. No code change is
required — only `STRIPE_MODE=live` and the `STRIPE_LIVE_*` values.

### Test-mode setup

1. In Stripe **test mode**, create a Plus product with two active, fixed USD
   recurring prices: one every month and one every year. Copy their `price_…`
   IDs. The Plus page reads the amounts from Stripe; the consent snapshot must
   match those amounts before Checkout can begin.
2. Configure the following server environment variables (never put secrets in
   `VITE_*` variables or commit them). These are the test-mode values; for live,
   set `STRIPE_MODE=live` and the `STRIPE_LIVE_*` names from the table above:

   ```dotenv
   BILLING_ENABLED=true
   STRIPE_SECRET_KEY=sk_test_...
   STRIPE_PRICE_MONTHLY=price_...
   STRIPE_PRICE_YEARLY=price_...
   STRIPE_WEBHOOK_SECRET=whsec_...
   PUBLIC_APP_URL=http://localhost:5055
   PORT=5055
   ```

   Existing `STRIPE_PRICE_PLUS_MONTHLY` / `STRIPE_PRICE_PLUS_YEARLY` names are
   supported as fallback aliases. Use Postgres (`DATABASE_URL`) for durable
   accounts, plans, Stripe customer/subscription associations, consent, purchases,
   audits and paywall snapshots. Without it, local memory storage resets when
   the server restarts. See the one-off billing-data import instructions below.
3. In Stripe's **test Customer Portal settings**, save a configuration that
   enables subscription management and cancellation at the end of the billing
   period. Keep the product catalog limited to the configured Plus prices if
   allowing plan changes. The in-app two-tap cancellation route also remains
   available. See [Stripe's portal setup](https://docs.stripe.com/customer-management/integrate-customer-portal).
4. Forward signed snapshot events locally with the Stripe CLI:

   ```bash
   stripe login
   stripe listen --events checkout.session.completed,customer.subscription.updated,customer.subscription.deleted,invoice.paid,invoice.payment_failed --forward-to localhost:5055/api/billing/webhook
   ```

   Set `STRIPE_WEBHOOK_SECRET` to the `whsec_…` printed by that listener, then
   restart `npm run dev`. For a hosted test deployment, register the HTTPS
   `/api/billing/webhook` endpoint in Stripe test mode and use that endpoint's
   signing secret. See [Stripe's webhook setup](https://docs.stripe.com/webhooks).
5. Sign in, visit `/plus`, select Monthly or Yearly, and click **Subscribe**.
   Use the test card `4242 4242 4242 4242` with a future expiry and any CVC.
   After returning, the page polls the authenticated account for webhook
   confirmation. A success URL alone does not grant access. Use **Manage /
   cancel subscription** to open the portal; it derives the customer ID from
   the signed-in account, not the request body.
6. Verify `/api/auth/me` reports `plan: "plus"`. Schedule cancellation through
   the portal: access remains Plus while the subscription is active/trialing.
   After final cancellation/deletion it returns to free. Inactive, past-due,
   unpaid, or unrecognised-price subscriptions do not grant Plus. Webhook
   reconciliation reads current Stripe state, so repeated or delayed events
   cannot re-enable a canceled subscription or revoke a newer active one.
   Use a real test Checkout/Portal lifecycle to exercise the account mapping;
   standalone `stripe trigger` fixtures usually lack a persisted customer/account binding.

Endpoints:

- `GET /api/billing/config`: test availability and configured price amounts.
- `POST /api/billing/consent`: existing consent/paywall snapshot capture.
- `POST /api/billing/checkout`: authenticated `{ "plan": "plus", "interval": "month" | "year" }`;
  returns `{ "url": "…" }` after matching consent and price validation.
- `POST /api/billing/portal`: authenticated; returns the account's portal URL.
- `POST /api/billing/webhook`: verifies `Stripe-Signature` against the original
  raw body and handles the subscription lifecycle. Failed processing returns
  a non-2xx response for Stripe to retry.

Webhook processing claims each event ID in `stripe_events` and commits the
marker, `users.plan`, entitlement status and billing records in one transaction.
Concurrent duplicate deliveries have no additional effects; a failed transaction
rolls back the marker so Stripe can retry. Different events for one customer are
serialized while current subscription state is reconciled. `users.plan` is the
account access authority; metadata `ownerId` cannot grant access. Customer and
subscription bindings are unique, and supported events without a matching user
return 503, log identifying event/reference IDs and alert through the existing
error reporter (Sentry when `SENTRY_DSN` is configured). Repair the binding before
retrying the event. The webhook bypasses the global write limiter but still
requires a valid signature on every delivery. Notifications run after commit,
are attempted once, and are not replayed on duplicate delivery; this is not a
durable notification outbox.

Before deploying the unique binding indexes, check existing data for duplicates:

```sql
SELECT stripe_customer_id, count(*) FROM entitlements
WHERE stripe_customer_id IS NOT NULL GROUP BY stripe_customer_id HAVING count(*) > 1;
SELECT stripe_subscription_id, count(*) FROM entitlements
WHERE stripe_subscription_id IS NOT NULL GROUP BY stripe_subscription_id HAVING count(*) > 1;
```

Resolve conflicting ownership manually before boot/schema application; the
migration deliberately fails rather than merging financial ownership. Event
markers contain no owner data and remain after account deletion.

Automated coverage uses a mocked Stripe API plus real SDK webhook signatures;
no Stripe credentials or network payments are needed for `npm test`. A real
Stripe-account end-to-end test requires your own test keys, price IDs and CLI
listener. All existing catalog content remains free until explicitly marked
`isPlus`; subscribing changes the account plan, not the catalog flags.


### End-to-end subscription test (Stripe test mode)

`e2e/plus-subscription.spec.ts` walks the whole subscription against the real
Stripe **test-mode** API: a guest sees the Plus lock, signs up and verifies,
pays in Stripe Checkout with the `4242…` test card, the webhook grants Plus,
signed playback is issued, the subscription is cancelled in the Stripe Customer
Portal, access lasts to the period end and is then removed, and every webhook
is replayed to prove it is not applied twice.

```bash
STRIPE_TEST_SECRET_KEY=sk_test_… \
STRIPE_TEST_PRICE_MONTHLY=price_… STRIPE_TEST_PRICE_YEARLY=price_… \
PLUS_E2E_DATABASE_URL=postgresql://localhost:5432/postgres \
npx playwright test e2e/plus-subscription.spec.ts
```

- **Test mode only.** A live key in any of those variables is refused, and
  `STRIPE_LIVE_*` is never read. The Stripe test account also needs its
  Customer Portal settings saved with cancellation allowed.
- **Never your real data.** `DATABASE_URL` and `.env` are ignored. The database
  must be a Postgres on this machine; the test creates a throwaway
  `plus_e2e_…` database on it and drops it afterwards. It starts its own server
  on a free port, with its own webhook signing secret and mail sink.
- **No keys, no result.** Without all four variables the test is reported as
  *skipped*, with the missing names in its title. It never falls back to mocks
  (`e2e/stripe-plus.spec.ts` is the mocked UI test). CI has no Stripe keys, so
  it skips there too.
- Three things are arranged rather than waited for, and the spec's header says
  so: webhooks are relayed (Stripe cannot reach 127.0.0.1 — the test reads the
  events Stripe generated and delivers them signed), the period end is brought
  forward by ending the subscription through the API, and playback tokens are
  verified against a throwaway signing key rather than streamed from Mux.

## Mux video uploads and playback

Create a Mux API access token with Video read/write permissions and put
`MUX_TOKEN_ID` and `MUX_TOKEN_SECRET` in your local `.env` or server environment.
These credentials are used only by the admin script; they are never bundled
into the browser. The existing `hls.js` dependency supplies browser HLS playback
(native HLS is used on Safari). No Mux SDK install is needed.

Run from the repository root with a real catalog slug:

```bash
npm run upload:mux -- --kind pose --slug tadasana --file /path/to/pose.mp4 --captions /path/to/English.vtt
npm run upload:mux -- --kind class --slug front-splits --file /path/to/class.mp4
```

The script reads the catalog `isPlus` flag: Plus uploads request `playback_policies: ["signed"]`, and free uploads request `["public"]`. It streams the file using
the signed upload URL, polls until the asset is ready, and saves its playback ID
with `provider: "mux"`, `asset_id` and `playback_policy` in `pose_media`. It does not load the whole video into memory. Failed
uploads/processing never install a new playback ID. Processing times out after
about 15 minutes; the upload and asset IDs are saved under `.data/mux-uploads/`.
After an interrupted processing wait, resume without uploading a second copy:

```bash
npm run upload:mux -- --kind pose --slug tadasana --resume UPLOAD_ID --captions /path/to/English.vtt
```

`--resume` only resumes the readiness check; a failed file transfer must be
uploaded again. Existing remote assets are not automatically deleted. See
[Mux Direct Uploads](https://www.mux.com/docs/guides/upload-files-directly).

Playback IDs use the existing Postgres `pose_media` table when `DATABASE_URL`
is configured. Otherwise they persist in `.data/pose-stream-ids.json`; restart
the app after an admin upload in memory mode so it reloads that seed file.
Class records use the namespace `class-<pathway-slug>` and do not replace pose
records. Refresh the page to clear cached media manifests. Keep `.data/` if
using file-backed IDs across deployments, or use Postgres. Per-record Mux
selection works with the existing default stream provider; no
`STREAM_PROVIDER=mux` change is required.

For Plus playback, create a Mux URL signing key and set server-only
`MUX_SIGNING_KEY_ID` and `MUX_SIGNING_KEY_PRIVATE` (PEM or Mux's base64-encoded
PEM). Never use a `VITE_` prefix for credentials. See
[Mux signed playback](https://www.mux.com/docs/guides/secure-video-playback).

`GET /api/poses/:slug/playback-token` (or
`GET /api/classes/:slug/playback-token`) resolves the stored signed playback ID
and checks the authenticated `users.plan` on every request. Guests/free accounts
cannot obtain tokens, even by supplying a different playback ID or plan. It
returns `{ token, expiresAt, playbackId, hls }`, with a 15-minute RS256 video JWT
and `Cache-Control: private, no-store`. Media manifests use the same authorization
and supply the signed HLS URL to the existing players. Signed manifests are not
kept in the module cache; visible players refresh their query every 10 minutes.
Missing signing keys fail closed. Public free URLs do not receive JWTs. Issued
tokens remain usable until expiry after a downgrade; they are bearer credentials.

Existing rows default to `public` for compatibility. Before marking existing Mux
content Plus, create a signed playback ID for its asset, remove **all public
playback IDs in Mux**, then update `pose_media` with the signed ID, `asset_id`
and `playback_policy = 'signed'` (or re-upload with the catalog marked Plus).
Changing a database flag alone cannot revoke an existing public Mux URL. The
upload script rejects resumed Plus assets that retain public IDs. Plus manifests
refuse known public Mux rows until migration; no remote assets are deleted by
this script. Uploaded captions copied into static assets remain public; use
Mux in-stream captions for caption content requiring the same protection.

Optional `--captions` takes an English WebVTT file timed to the uploaded video.
The script copies it to `client/public/captions/uploads/` and associates its URL
with that specific playback ID. Include these files in the deployed static
assets (rebuild after uploading captions for production). Existing generated
pose-clip captions are never silently attached to an uploaded stream. Mux
in-stream captions also work through native HLS/hls.js. Without captions,
`VideoPlayer` still provides standard play, pause, volume and fullscreen
controls. Playback is user-initiated, with no autoplay.

The pose media slot displays uploaded media as an idle video preview, falling
back to its current reference image when no source exists or playback fails.
Starting the guided pose lesson unmounts/pauses that preview and retains the
reviewed-media rules and existing timeline. `ClassPlayer` occupies the existing
class/program hero slot on `/pathways/:slug`, using
`GET /api/classes/:slug/media`; it similarly retains the current image until
video metadata is ready and after load errors or a 15-second loading timeout.
The pose-by-pose guided player and its timer are unchanged. Plus class media
uses the account entitlement check, including access through the namespaced
pose-media URL.

For authored content, optional `videoUrl` or Mux `playbackId` fields on an asana
or pathway can also drive the player; the admin script saves hosted IDs in the
media store instead of editing the catalog or generated `data/poses.json`.
Free videos use public playback; Plus videos use signed playback as described
above. A signed playback ID alone does not grant access. Uploading does not certify an
asset as a reviewed teaching demonstration or change any review status in
`instructorMediaManifest.ts`; that remains a separate human content workflow.


Account deletion (`DELETE /api/auth/account`) verifies the password, checks
current Stripe subscriptions, and cancels active/trialing subscriptions
immediately before deleting the account. Scheduled end-of-period cancellation
is replaced by immediate cancellation. Stripe lookup/cancellation failures (or
failure to record confirmation) return `502` with
`SUBSCRIPTION_CANCELLATION_FAILED`; the account, session and practice data stay
available for retry. This still requires test-mode Stripe credentials even if
new Checkout is disabled.

Confirmed cancellations are recorded in
the `billing_consent_audit` table (`kind = account_cancellation`) with the subscription ID, Stripe's
cancellation timestamp, and reason `account_deletion`, without owner IDs or
email addresses. Full owner cleanup removes entitlement
records and pending consent from the configured store. Guest-practice transfers remove the source billing
record without changing destination account billing. A practice-history-only
wipe retains the subscription/customer association. Late subscription webhooks
for a deleted account are logged and alerted, returning 503 for investigation without recreating its entitlement. Already-processed event IDs are acknowledged as duplicates.


## Billing data storage and one-off import

With `DATABASE_URL`, all live billing records use Postgres through `IStorage`:

- `billing_pending_consent`: one pending consent per owner, consumed with an
  atomic `DELETE … RETURNING` so concurrent webhooks cannot both take it.
- `billing_purchases`: original purchase fields, chronological order and refund
  updates, indexed by owner.
- `billing_consent_audit`: append-only captured consent payloads. Anonymous
  account-cancellation confirmations use a separate `account_cancellation`
  kind and are excluded from consent-audit reads.
- `billing_paywall_snapshots`: immutable IDs and exact captured HTML; the
  existing 500,000-character cap still applies to new snapshots.

The existing `entitlements` table also keeps the full billing payload in
`billing_details` (cancellation tokens, consent links, first-charge/refund
fields, email and renewal reminders), alongside its existing core columns.
There are no runtime billing reads or writes under `.data/`. Without
`DATABASE_URL`, the same operations use isolated in-memory maps, which reset
on restart. DB errors propagate to the API rather than silently switching to
file storage; scheduled reminder errors are retried on the next tick.

For an installation with legacy `.data/` billing files:

1. Pause billing writes/the old app and back up its `.data/` directory.
2. Validate the export without changing any data:

   ```bash
   npm run migrate:billing -- --directory /path/to/legacy/.data --dry-run
   ```

3. Set the destination `DATABASE_URL` in the environment or local `.env`, then
   run the import with the new code:

   ```bash
   npm run migrate:billing -- --directory /path/to/legacy/.data
   ```

   For a local PostgreSQL server without TLS, include `?sslmode=disable` in
   `DATABASE_URL`.

   The script applies the idempotent SQL schema and imports entitlements,
   pending consent, purchases, consent-audit JSONL, paywall HTML snapshots, and
   any account-cancellation JSONL. It validates all source records before the
   data transaction. Invalid records identify their file/line and fail the
   import. No legacy files are deleted or modified.
4. Start the new app. Existing destination records win on ID/owner conflicts;
   re-running during cutover skips them rather than overwriting a later refund
   or consent. Imported audit IDs and snapshot IDs remain unchanged. Keep the
   original export as a backup, not as an ongoing sync source: billing data is
   no longer automatically imported on every boot.

The normal import requires `DATABASE_URL` so it cannot accidentally report a
successful migration into disposable memory storage. `--dry-run` needs no DB.
For local PostgreSQL contract tests, set `BILLING_TEST_DATABASE_URL` to a test
DB; tests create and drop their own unique schema. CI provisions PostgreSQL
for these tests without enabling account persistence for unrelated unit tests.


### Guest identity and subscription verification

Production requires `DEVICE_ID_SECRET`. Preserve its existing value: v1 guest
cookie/proof format and HMAC input are unchanged. Billing cancellation secrets
never sign device identity; `SESSION_SECRET` is a development-only fallback.
Before deploying, verify the production device secret matches the key used for
existing guest cookies. If production previously relied on `SESSION_SECRET`
(or the old billing-secret fallback), copy that exact signing value into
`DEVICE_ID_SECRET` without rotating it. A cookie signed with a different key
cannot remain valid automatically. The production-cookie regression test uses
an independently generated v1 cookie; it does not inspect live production keys.

Checkout requires `emailVerified: true` and returns 403 with
`EMAIL_NOT_VERIFIED` otherwise, including on deployments without email delivery.
Plus Subscribe sends guests to `/account?tab=create` and unverified accounts to `/verify`.
Configure email delivery so those accounts can verify before subscribing.
