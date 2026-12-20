/** Standalone lessons run independently of the timed practice clock. */
function studioLesson(slug: string, seconds: number, { version = 1, instructor = "3D instructor", portrait = false } = {}) {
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

export const studioPoseDrafts = new Map([
  studioLesson("tadasana", 60, { version: 4, instructor: "AI-generated instructor", portrait: true }),
  studioLesson("vrksasana", 110, { version: 2, instructor: "AI-generated instructor with 3D leg animation", portrait: true }),
  studioLesson("virabhadrasana-ii", 40),
  studioLesson("virabhadrasana-i", 40),
  studioLesson("trikonasana", 40),
]);
