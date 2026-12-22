/** Standalone lessons run independently of the timed practice clock. */
function studioPreview(slug: string, seconds: number, { version = 1, instructor = "3D instructor", portrait = false } = {}) {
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

/** Only these versioned exports are public previews. This list never authorizes timed teaching. */
export const studioPoseDemos = new Map([
  studioPreview("tadasana", 60, { version: 4, instructor: "AI-generated instructor", portrait: true }),
  studioPreview("vrksasana", 110, { version: 2, instructor: "AI-generated instructor with 3D leg animation", portrait: true }),
  studioPreview("virabhadrasana-ii", 40, { version: 2 }),
  studioPreview("virabhadrasana-i", 40, { version: 2 }),
  studioPreview("trikonasana", 40, { version: 2 }),
]);
