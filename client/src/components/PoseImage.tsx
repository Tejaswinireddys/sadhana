/**
 * PoseImage — illustrated pose photo (`/poses/<slug>.{webp,png}`).
 * Lazy decode, soft fade-in, optional breath scale, skeleton + SVG fallback.
 * Serves WebP via `<picture>` when generated (`npm run gen:pose-webp`), PNG fallback.
 *
 * Fit: every pose source is authored at 600x1200 (1:2, full standing figure).
 * `object-cover` in a wide/short container clips head and feet — bad while
 * teaching. Default to `contain` so the figure is never cut. Library cards
 * intentionally pass `fit="cover"` with a fixed 3:4 frame and a cream
 * (`bg-background`) wash so thumbnails fill without grey side bands.
 */
import { useCallback, useState } from "react";
import { PoseSvg } from "@/components/PoseSvg";
import { asanaBySlug } from "@/data/content";
import { resolvePoseImageSources } from "@/lib/poseImageSources";
import {
  LIVE_ACTION_STILL_HEIGHT,
  LIVE_ACTION_STILL_WIDTH,
  isLiveActionPoseMedia,
} from "@/data/liveActionPoseMedia";
import { accurateImageAlt, poseImageWithheld } from "@/data/poseImageAccuracy";
import { WithheldPoseImage } from "@/components/WithheldPoseImage";
import { cn } from "@/lib/utils";
import { fetchPriority } from "@/lib/fetchPriority";

export function PoseImage({
  slug,
  alt,
  className,
  breath = true,
  rounded = "rounded-2xl",
  aspect,
  shadow = true,
  sizes = "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw",
  priority = false,
  fit = "contain",
  thumb = false,
  testId,
}: {
  slug: string;
  /** Override. Defaults to the stored pose-record `imageAlt`. Empty string does not blank a stored alt. */
  alt?: string;
  className?: string;
  breath?: boolean;
  rounded?: string;
  aspect?: string;
  shadow?: boolean;
  /** Hint for responsive layout. */
  sizes?: string;
  /** Eager load for LCP heroes */
  priority?: boolean;
  /** `contain` (default) never clips the figure; `cover` only for decorative crops. */
  fit?: "contain" | "cover";
  /**
   * Small list/row rendering. Loads the pre-scaled /poses/thumbs asset when
   * one exists (via resolvePoseImageSources) and skips the blur-up layer,
   * which is pure cost at this size. Off-screen thumbs stay `loading="lazy"`;
   * pass `priority` for above-fold heroes.
   */
  thumb?: boolean;
  testId?: string;
}) {
  const [loaded, setLoaded] = useState(false);
  const [errored, setErrored] = useState(false);
  // Pre-scaled thumbs are optional (see script/gen-pose-thumbs.ts). If one is
  // missing we fall back to the full-size asset rather than showing nothing.
  const [useFullSize, setUseFullSize] = useState(false);
  const asana = asanaBySlug(slug);
  const poseKey = asana?.pose ?? "mountain";
  // Describe what is drawn. For a pose whose illustration does not match its
  // instructions, the stored alt describes the pose as written — which tells a
  // screen-reader user something the picture does not contain.
  const resolvedAlt = accurateImageAlt(slug, asana?.imageAlt || alt || "");
  // Only reach for a thumb the generator actually produced. The onError
  // fallback below still covers a file that disappears after generation.
  const resolved = resolvePoseImageSources(slug, {
    thumb: thumb && !useFullSize,
    baseUrl: import.meta.env.BASE_URL,
  });
  const thumbAvailable = resolved.usesThumb;
  const src = resolved.src;
  const webpSrc = resolved.webpSrc;
  // Above-fold only (detail heroes / LCP). Grid thumbs are lazy so /asanas
  // does not start hundreds of downloads before the first paint.
  const eager = priority;
  // Always reserve a sized box (authored pose frame is 1:2) to keep CLS near zero.
  const aspectClass = aspect ?? "aspect-[1/2]";
  const aspectRatioCss = (() => {
    if (!aspect) return "1 / 2";
    if (aspect.includes("aspect-square") || aspect.includes("aspect-[1/1]")) return "1 / 1";
    if (aspect.includes("aspect-[4/3]")) return "4 / 3";
    if (aspect.includes("aspect-[3/4]")) return "3 / 4";
    if (aspect.includes("aspect-[1/2]")) return "1 / 2";
    const m = aspect.match(/aspect-\[(\d+)\s*\/\s*(\d+)\]/);
    if (m) return `${m[1]} / ${m[2]}`;
    return "1 / 2";
  })();

  /**
   * A cached image can finish decoding before React attaches `onLoad`, so the
   * event never fires and the node stays at `opacity: 0` — visible pixels,
   * invisible element — until an unrelated re-render (toggling the theme,
   * typing in a field) happens to repaint it. Checking `complete` on the ref
   * closes that race.
   */
  const attachImg = useCallback((node: HTMLImageElement | null) => {
    if (node?.complete && node.naturalWidth > 0) setLoaded(true);
  }, []);

  const handleError = () => {
    if (thumbAvailable) {
      setUseFullSize(true);
      return;
    }
    setErrored(true);
  };

  if (poseImageWithheld(slug)) {
    return (
      <div
        className={cn("relative w-full overflow-hidden", rounded, aspectClass, className)}
        style={{ aspectRatio: aspectRatioCss }}
        data-testid={testId ?? `pose-image-${slug}`}
      >
        <WithheldPoseImage slug={slug} compact={thumb} className={rounded} />
      </div>
    );
  }

  return (
    <div
      className={cn(
        "relative w-full overflow-hidden",
        // Cream, not the gray accent wash. That wash was the placeholder flash
        // on /welcome and Home while a lazy bitmap was still decoding.
        "bg-background",
        rounded,
        aspectClass,
        className,
      )}
      style={{ aspectRatio: aspectRatioCss }}
      data-testid={testId ?? `pose-image-${slug}`}
    >
      {!loaded && !errored && !thumb && (
        // LQIP blur from the same asset. Skipped for thumbs — a blur pass
        // costs more than it buys at 64px, and a gray skeleton there read as
        // a broken card. WebP, not the PNG fallback: a plain <img> here
        // downloaded the full master next to the WebP the <picture> picked.
        <img
          src={webpSrc}
          alt=""
          aria-hidden
          width={isLiveActionPoseMedia(slug) ? LIVE_ACTION_STILL_WIDTH : 600}
          height={isLiveActionPoseMedia(slug) ? LIVE_ACTION_STILL_HEIGHT : 1200}
          className={cn(
            "pointer-events-none absolute inset-0 h-full w-full scale-110 object-cover opacity-50 blur-xl",
            rounded,
          )}
          loading={priority ? "eager" : "lazy"}
          decoding="async"
        />
      )}
      {/* `absolute inset-0` gives the picture a definite box. Without it the
          img's h-full resolves against an auto-height picture, the bitmap
          stays at its intrinsic size, and overflow:hidden shows the empty
          corner — a blank cream square for any pose drawn in the middle. */}
      {!errored && (
        <picture key={src} className="absolute inset-0 block h-full w-full">
          <source srcSet={webpSrc} type="image/webp" sizes={sizes} />
          <img
            ref={attachImg}
            src={src}
            alt={resolvedAlt}
            width={
              thumbAvailable
                ? 160
                : isLiveActionPoseMedia(slug)
                  ? LIVE_ACTION_STILL_WIDTH
                  : 600
            }
            height={
              thumbAvailable
                ? 160
                : isLiveActionPoseMedia(slug)
                  ? LIVE_ACTION_STILL_HEIGHT
                  : 1200
            }
            sizes={sizes}
            loading={eager ? "eager" : "lazy"}
            decoding="async"
            {...fetchPriority(priority ? "high" : "auto")}
            onLoad={() => setLoaded(true)}
            onError={handleError}
            className={cn(
              "relative z-[1] block select-none",
              fit === "cover" ? "object-cover" : "object-contain",
            rounded,
            "h-full w-full",
            shadow ? "shadow-soft-lg" : "",
            // Stay visible while the bitmap decodes. Fading in from opacity 0
            // flashed a gray box on /welcome, Home, and the library.
            "opacity-100",
            loaded && breath ? "photo-breath" : "",
          )}
            draggable={false}
          />
        </picture>
      )}
      {errored && (
        <div
          className={cn(
            "flex h-full w-full flex-col items-center justify-center gap-2 bg-accent/40 text-primary",
            rounded,
            aspectClass,
          )}
          data-testid={`pose-image-fallback-${slug}`}
          role="img"
          aria-label={resolvedAlt}
        >
          <PoseSvg pose={poseKey} size={96} className="opacity-80" />
          <span className="px-3 text-center text-xs text-muted-foreground">Line illustration</span>
        </div>
      )}
    </div>
  );
}
