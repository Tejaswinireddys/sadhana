/**
 * This pose's own still, as large as its box allows, with the whole body in
 * view. Tall drawings with a reviewed frame lose their empty paper; everything
 * else is shown exactly as it is.
 */
import type { ImgHTMLAttributes } from "react";
import { PoseReferenceImage } from "@/components/PoseReferenceImage";
import { poseStillFrame } from "@/data/poseStillFrames";
import { cn } from "@/lib/utils";

const DRAWING_WIDTH = 600;
const DRAWING_HEIGHT = 1200;

export function PoseTeachingStill({
  slug,
  mirrored = false,
  className,
  style,
  ...img
}: ImgHTMLAttributes<HTMLImageElement> & { slug: string; mirrored?: boolean }) {
  const frame = poseStillFrame(slug);
  const flip = mirrored ? "scaleX(-1)" : undefined;
  if (!frame) {
    return (
      <PoseReferenceImage
        width={DRAWING_WIDTH}
        height={DRAWING_HEIGHT}
        {...img}
        className={cn("h-full w-full object-contain object-center", className)}
        style={{ ...style, transform: flip }}
      />
    );
  }
  const shown = frame.bottom - frame.top;
  const aspect = DRAWING_WIDTH / (DRAWING_HEIGHT * shown);
  return (
    <div className="flex h-full w-full items-center justify-center [container-type:size]">
      <div
        className="relative overflow-hidden rounded-xl"
        style={{
          width: `min(100cqw, ${(100 * aspect).toFixed(2)}cqh)`,
          aspectRatio: `${aspect}`,
          transform: flip,
        }}
      >
        <PoseReferenceImage
          {...img}
          width={DRAWING_WIDTH}
          height={DRAWING_HEIGHT}
          className={cn("absolute left-0 h-auto w-full max-w-none", className)}
          style={{ ...style, top: `${(-frame.top / shown) * 100}%` }}
        />
      </div>
    </div>
  );
}
