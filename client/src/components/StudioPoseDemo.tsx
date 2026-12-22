import { useRef, useState } from "react";
import { Play } from "lucide-react";
import {
  Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger,
} from "@/components/ui/dialog";
import { studioPoseDemos } from "@/data/studioPoseDemos";
import { formatClock, formatDuration } from "@/lib/formatDuration";
import { claimPageMedia } from "@/lib/pageMedia";

/** Opening the dialog starts a separate viewing session. Closing it unloads the local MP4. */
export function StudioPoseDemo({ slug, english, variant = "card", embedded = false }: {
  slug: string;
  english: string;
  variant?: "card" | "compact" | "featured";
  /** True when already wrapped inside a Card container (avoids nested border/shadow). */
  embedded?: boolean;
}) {
  const heading = useRef<HTMLHeadingElement>(null);
  const [failed, setFailed] = useState(false);
  const [portrait, setPortrait] = useState(false);
  const [activeCue, setActiveCue] = useState("");
  const demo = studioPoseDemos.get(slug);
  if (!demo) return null;
  const { mp4, captions, poster, seconds, instructor } = demo;
  const film = portrait && demo.portrait ? demo.portrait : { mp4, poster };
  const featuredPoster = demo.portrait?.poster ?? poster;
  const owner = `studio-demo:${slug}`;
  const title = `${english} · unreviewed video preview`;
  const claimPlayback = () => claimPageMedia(owner);
  const triggerClasses = {
    compact: "inline-flex min-h-11 shrink-0 items-center gap-1 rounded-md px-1 text-sm font-medium text-primary hover:underline",
    featured: "group flex w-full items-center gap-3 rounded-2xl border bg-card p-3 text-left shadow-soft hover:border-primary/50 sm:gap-5",
    card: embedded
      ? "group block w-full text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      : "group mx-auto block w-full max-w-3xl overflow-hidden rounded-2xl border bg-card text-left shadow-soft focus-visible:ring-2 focus-visible:ring-ring",
  };
  return (
    <Dialog onOpenChange={(open) => {
      if (open) {
        setFailed(false);
        setActiveCue("");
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
            <img src={featuredPoster} alt="" width={1920} height={1080}
              className="h-20 w-16 shrink-0 rounded-xl object-cover object-[50%_15%] sm:h-24 sm:w-[4.8rem]" />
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
        ) : variant === "compact" ? (
          <><Play className="h-4 w-4 fill-current" aria-hidden /> Preview</>
        ) : (
          <>
            <span className="relative block aspect-video w-full bg-background">
              <img
                className="absolute inset-0 h-full w-full object-contain"
                src={poster}
                alt=""
                width={1920}
                height={1080}
                loading="eager"
                decoding="async"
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
          {instructor} · AI narration · {formatDuration(seconds)} · Video preview · No instructor review yet
        </DialogDescription>
        <video
          aria-label={title}
          className={portrait
            ? "mx-auto aspect-[9/16] max-h-[min(75dvh,calc(95dvh-12rem))] min-w-0 max-w-full rounded-lg bg-muted object-contain"
            : "aspect-video max-h-[65dvh] w-full rounded-lg bg-muted object-contain"}
          src={film.mp4}
          poster={film.poster}
          data-media-owner={owner}
          onPlay={claimPlayback}
          onLoadedMetadata={(e) => {
            // Keep WebVTT cues available for assistive/programmatic inspection without
            // painting duplicate subtitles over the video's built-in text panel by default.
            const track = e.currentTarget.textTracks?.[0];
            if (track && track.mode === "disabled") track.mode = "hidden";
            const cue = track?.activeCues?.[0] as VTTCue | undefined;
            if (cue?.text) setActiveCue(cue.text);
          }}
          onTimeUpdate={(e) => {
            const cue = e.currentTarget.textTracks?.[0]?.activeCues?.[0] as VTTCue | undefined;
            setActiveCue(cue?.text ?? "");
          }}
          onError={() => setFailed(true)}
          controls
          autoPlay
          playsInline
          data-testid="studio-demo-player"
        >
          <track kind="captions" label="English" srcLang="en" src={captions} />
        </video>
        {portrait && !failed && (
          <p
            className="min-h-10 rounded-md bg-muted/60 px-3 py-2 text-center text-sm font-medium text-foreground"
            data-testid="studio-demo-portrait-caption"
            aria-live="polite"
          >
            {activeCue || "Follow the breath and posture cues."}
          </p>
        )}
        {failed && (
          <p role="alert" className="text-sm">
            This video couldn’t load. Close the player to continue with the written instructions.
          </p>
        )}
      </DialogContent>
    </Dialog>
  );
}
