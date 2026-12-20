import { useRef, useState } from "react";
import { Play } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { studioPoseDemos } from "@/data/studioPoseDemos";
import { formatClock, formatDuration } from "@/lib/formatDuration";
import { claimPageMedia } from "@/lib/pageMedia";

/** Opening the dialog starts a separate viewing session. Closing it unloads the local MP4. */
export function StudioPoseDemo({ slug, english, variant = "card", onSessionOpenChange }: {
  slug: string;
  english: string;
  variant?: "card" | "compact" | "featured" | "session";
  /** Guided practice pauses and restores its own speech, media and timer together. */
  onSessionOpenChange?: (open: boolean) => void;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [failed, setFailed] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const demo = studioPoseDemos.get(slug);
  if (!demo) return null;
  const { mp4, captions, poster, seconds, instructor } = demo;
  const film = portrait && demo.portrait ? demo.portrait : { mp4, poster };
  const owner = `studio-demo:${slug}`;
  const title = `${english} · Sadhana studio lesson`;
  const claimPlayback = () => {
    // claimPageMedia cancels speech synthesis, which would lose the paused cue.
    if (!onSessionOpenChange) claimPageMedia(owner);
  };
  const triggerClasses = {
    compact: "inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1 text-sm font-medium text-primary hover:underline",
    featured: "group flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-soft hover:border-primary/50 sm:gap-5",
    session: "absolute right-1 top-1 z-20 inline-flex min-h-11 items-center gap-1.5 rounded-full border bg-card px-3 text-sm font-medium text-primary shadow-soft hover:bg-accent",
    card: "group mx-auto block w-full max-w-3xl overflow-hidden rounded-2xl border bg-card text-left shadow-soft focus-visible:ring-2 focus-visible:ring-ring",
  };
  return (
    <Dialog onOpenChange={(open) => {
      onSessionOpenChange?.(open);
      if (open) {
        setFailed(false);
        // Choose once so rotating the device won't restart a lesson.
        setPortrait(!!demo.portrait && window.matchMedia("(max-width: 639px) and (orientation: portrait)").matches);
        claimPlayback();
      }
    }}>
      <DialogTrigger
        data-testid={variant === "featured" ? `featured-demo-${slug}` : `studio-demo-${slug}`}
        aria-label={`Watch ${title}, ${formatDuration(seconds)}`}
        className={triggerClasses[variant]}
      >
        {variant === "featured" ? (
          <>
            <img src={poster} alt="" width={1920} height={1080}
              className="h-20 w-16 shrink-0 rounded-xl object-cover object-left sm:h-24 sm:w-[4.8rem]" />
            <span className="flex-1">
              <span className="block font-serif text-lg font-semibold leading-tight sm:text-xl">Watch {english}</span>
              <span className="mt-1 block text-sm text-muted-foreground">
                {formatDuration(seconds)} · Unreviewed preview
              </span>
            </span>
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground group-hover:bg-primary/90">
              <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
            </span>
          </>
        ) : variant === "session" ? (
          <><Play className="h-4 w-4 fill-current" aria-hidden /> Video · {formatDuration(seconds)}</>
        ) : variant === "compact" ? (
          <><Play className="h-4 w-4 fill-current" aria-hidden /> Demo</>
        ) : (
          <>
            <span className="relative block aspect-video w-full bg-muted">
              <img
                className="absolute inset-0 h-full w-full object-contain"
                src={poster}
                alt=""
                width={1920}
                height={1080}
              />
              <span className="absolute bottom-3 right-3 rounded bg-foreground px-2 py-1 text-xs tabular-nums text-background">
                {formatClock(seconds)}
              </span>
            </span>
            <span className="flex items-center gap-3 px-4 py-3">
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-primary text-primary-foreground group-hover:bg-primary/90">
                <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden />
              </span>
              <span>
                <span className="block font-serif text-xl font-semibold">Watch {english}</span>
                <span className="text-sm text-muted-foreground">{instructor} · AI narration · Unreviewed preview</span>
              </span>
            </span>
          </>
        )}
      </DialogTrigger>
      <DialogContent
        className="max-h-[95dvh] max-w-6xl grid-cols-1 gap-2 overflow-y-auto p-3 sm:p-5"
        onOpenAutoFocus={(event) => {
          // Keep keyboard focus in the dialog until the viewer selects a control.
          event.preventDefault();
          heading.current?.focus();
        }}
      >
        <DialogTitle ref={heading} tabIndex={-1} className="pr-12 font-serif text-xl outline-none">
          {english}
        </DialogTitle>
        <DialogDescription className="pr-12">
          {instructor} · AI narration · {formatDuration(seconds)} · No instructor review yet
        </DialogDescription>
        <video
          aria-label={title}
          className={portrait
            ? "mx-auto aspect-[9/16] max-h-[min(75dvh,calc(95dvh-10rem))] min-w-0 max-w-full rounded-lg bg-muted object-contain"
            : "aspect-video max-h-[65dvh] w-full rounded-lg bg-muted object-contain"}
          src={film.mp4}
          poster={film.poster}
          data-media-owner={owner}
          onPlay={claimPlayback}
          onError={() => setFailed(true)}
          controls
          autoPlay
          playsInline
          data-testid="studio-demo-player"
        >
          <track kind="captions" label="English" srcLang="en" src={captions} default />
        </video>
        {failed && (
          <p role="alert" className="text-sm">
            This video couldn’t load. Close the player to continue with the written instructions.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
