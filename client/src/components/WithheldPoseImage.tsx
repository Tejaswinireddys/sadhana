/**
 * Stands in for a pose illustration that contradicts its own instructions
 * (see `data/poseImageAccuracy.ts`). Describes the shape as the steps teach
 * it rather than showing a picture of a different one — and never invents a
 * replacement photo.
 */
import { peekCatalog } from "@/lib/catalogRegistry";
import { poseImageMismatch, withheldImageLabel } from "@/data/poseImageAccuracy";
import { cn } from "@/lib/utils";

export function WithheldPoseImage({
  slug,
  english: providedName,
  compact = false,
  className,
}: {
  slug: string;
  /** Public pages have a snapshot and do not load the full pose catalog. */
  english?: string;
  /** Thumbnail size: icon only, the description lives in the accessible label. */
  compact?: boolean;
  className?: string;
}) {
  const english = providedName ?? peekCatalog()?.asanaBySlug(slug)?.english ?? slug;
  const m = poseImageMismatch(slug);
  const label = withheldImageLabel(slug, english);
  const initials = english
    .split(/\s+/)
    .filter((w) => w && w[0] !== w[0]?.toLowerCase())
    .slice(0, 2)
    .map((w) => w[0])
    .join("");
  return (
    <div
      role="img"
      aria-label={label}
      title={label}
      className={cn(
        "flex h-full w-full min-h-0 min-w-0 flex-col items-center justify-center overflow-hidden text-center",
        "bg-secondary/40 text-foreground",
        compact ? "gap-0 p-1" : "gap-1.5 p-3 sm:p-4",
        className,
      )}
      data-testid={`pose-image-withheld-${slug}`}
    >
      <span
        aria-hidden
        className={cn(
          "flex items-center justify-center rounded-full bg-background/80 font-serif font-semibold text-primary",
          compact ? "h-6 w-6 text-[0.65rem]" : "h-9 w-9 text-sm",
        )}
      >
        {initials || "•"}
      </span>
      {!compact && (
        <div className="min-w-0 max-w-full space-y-1 overflow-hidden px-1">
          <span className="block truncate text-xs font-medium text-foreground">
            No illustration yet
          </span>
          <span className="block truncate text-[0.7rem] font-medium text-foreground/75">
            {english}
          </span>
          {m && (
            <span className="block text-xs leading-snug text-muted-foreground line-clamp-3">
              Steps ask for: {m.instructed}.
            </span>
          )}
        </div>
      )}
    </div>
  );
}
