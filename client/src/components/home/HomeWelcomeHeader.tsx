/** Presentational welcome header for Home priority ladder (audit §11).
 *  Right panel is a decorative "hero moment": a layered pose composition with a
 *  soft gradient, depth, and gentle breath motion (reduced-motion / motion-off safe).
 */
import { welcomeHeaderSubtitle, welcomeHeaderTitle } from "@/lib/welcomeTitle";
import { withPoseMediaVersion } from "@shared/poseMediaVersion";

const HERO_POSES = ["vrksasana", "tadasana", "balasana"];

export function HomeWelcomeHeader({
  hasCompletedSessions,
  displayName,
  dateLabel,
  practicedToday = false,
  reminderHour = 18,
  loading = false,
  signedIn = false,
}: {
  /** True once the practitioner has ≥1 completed session (a returning visitor). */
  hasCompletedSessions: boolean;
  /** The practitioner's display name, if we have a real one. */
  displayName?: string | null;
  dateLabel: string;
  /** Whether a session was already finished today. */
  practicedToday?: boolean;
  /** The hour they asked to be reminded at, for an evening line that is true. */
  reminderHour?: number;
  /** Saved practice has not arrived yet: say nothing about their history. */
  loading?: boolean;
  /** An account whose practice syncs to the server (not browser-only). */
  signedIn?: boolean;
}) {
  const base = import.meta.env.BASE_URL;
  const title = welcomeHeaderTitle({ hasCompletedSessions, displayName, loading });
  return (
    <header className="grid gap-6 md:grid-cols-[1.15fr_0.85fr] md:items-center">
      <div className="space-y-2">
        <p className="text-xs font-medium uppercase tracking-wide text-primary">Today</p>
        <p className="text-sm text-muted-foreground" data-testid="text-today-date">
          {dateLabel}
        </p>
        <h1 className="font-serif text-3xl font-semibold tracking-tight md:text-4xl" data-testid="text-welcome">
          {title}
        </h1>
        {/*
          This line used to read "One clear next step below" above nine
          equally-weighted sections. Say something that is true of today
          instead, or say nothing.
        */}
        <p className="max-w-xl text-muted-foreground" data-testid="text-home-subtitle">
          {welcomeHeaderSubtitle({
            loading,
            practicedToday,
            hasCompletedSessions,
            hour: new Date().getHours(),
            reminderHour,
            signedIn,
          })}
        </p>
      </div>

      {/* Hero composition — decorative, hidden on small screens to protect layout. */}
      <div
        className="relative hidden h-48 overflow-hidden rounded-3xl border border-card-border bg-card shadow-soft-lg md:block"
        aria-hidden
        data-testid="home-hero-scene"
      >
        {/* Warm ambient wash. Deliberately stronger than the pose art so the
            panel reads as a designed surface even before anything loads. */}
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_25%_15%,hsl(var(--primary)/0.22),transparent_60%),radial-gradient(ellipse_at_85%_90%,hsl(var(--secondary)/0.18),transparent_55%)]" />

        {/* Layered poses — largest in front, receding for depth.
            They paint as they decode on the wash above. A pulsing gray
            stand-in used to flash in front of them. */}
        <div className="absolute inset-y-0 right-0 flex items-end">
          {HERO_POSES.map((slug, i) => {
            const depth = HERO_POSES.length - 1 - i; // 0 = front
            const heights = ["h-[11.5rem]", "h-[9.5rem]", "h-[8rem]"];
            const opacity = [1, 0.85, 0.65];
            return (
              <img
                key={slug}
                src={withPoseMediaVersion(`${base}poses/${slug}.webp`)}
                alt=""
                width={600}
                height={1200}
                className={`hero-photo-breath -ml-6 w-auto rounded-2xl object-contain shadow-soft ${heights[depth]}`}
                style={{
                  opacity: opacity[depth],
                  transform: `translateY(${depth * 8}px) rotate(${(i - 1) * 2}deg)`,
                  zIndex: HERO_POSES.length - depth,
                  animationDelay: `${depth * 0.4}s`,
                }}
                loading="eager"
                decoding="async"
                draggable={false}
              />
            );
          })}
        </div>

        {/* Scrim behind the caption only — a full-width scrim washed the art out
            in light mode, and the caption sat *under* the z-indexed photos, so
            "Your practice, today" was clipped to "Your pr…". */}
        <div className="absolute inset-x-0 bottom-0 z-10 h-16 bg-gradient-to-t from-card via-card/80 to-transparent" />
        <span className="absolute bottom-3 left-4 z-20 rounded-full bg-background px-3 py-1 text-xs font-semibold text-foreground shadow-soft ring-1 ring-card-border">
          Your practice, today
        </span>
      </div>
    </header>
  );
}
