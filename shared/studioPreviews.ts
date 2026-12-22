/** Standalone lessons run independently of the timed practice clock. */
function studioPreview(slug: string, seconds: number, { version = 1, instructor = "AI-generated instructor", portrait = false } = {}) {
  const base = `/videos/studio/${slug}-v${version}`;
  return [slug, {
    seconds,
    instructor,
    mp4: `${base}.mp4`,
    poster: `${base}.jpg`,
    portrait: portrait ? { mp4: `${base}-portrait.mp4`, poster: `${base}-portrait.jpg` } : null,
    captions: `${base}.vtt`,
  }] as const;
}

/**
 * Only non-3D, versioned exports are public studio previews.
 * This list never authorizes timed teaching.
 */
export const studioPoseDemos = new Map([
  studioPreview("tadasana", 60, { version: 5, instructor: "AI-generated instructor", portrait: true }),
]);
