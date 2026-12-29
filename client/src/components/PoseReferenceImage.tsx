import type { ImgHTMLAttributes } from "react";
import { poseMediaPathname, withPoseMediaVersion } from "@shared/poseMediaVersion";

/** Existing pose PNGs have reviewed WebP equivalents; preserve the PNG fallback. */
export function PoseReferenceImage(props: ImgHTMLAttributes<HTMLImageElement>) {
  const src = props.src;
  const path = src ? poseMediaPathname(src) : "";
  const webp =
    path.includes("/poses/") && path.endsWith(".png")
      ? withPoseMediaVersion(path.slice(0, -4) + ".webp")
      : null;
  const versionedSrc = src ? withPoseMediaVersion(src) : src;
  return <picture className="contents">
    {webp && <source srcSet={webp} type="image/webp" />}
    <img {...props} src={versionedSrc} loading={props.loading ?? "lazy"} />
  </picture>;
}
