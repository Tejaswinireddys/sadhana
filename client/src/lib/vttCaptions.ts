/**
 * Parse WebVTT so a paused or scrubbed lesson can still show the spoken line.
 * Native <track> captions often stay on the previous cue when currentTime is
 * set while the video is paused — which is how the pose lesson drives the clip.
 */

export type VttCue = {
  start: number;
  end: number;
  text: string;
};

function parseTimestamp(raw: string): number | null {
  const stamp = raw.trim().replace(",", ".");
  const parts = stamp.split(":");
  if (parts.length < 2 || parts.length > 3) return null;
  const seconds = Number(parts[parts.length - 1]);
  const minutes = Number(parts[parts.length - 2]);
  const hours = parts.length === 3 ? Number(parts[0]) : 0;
  if (![hours, minutes, seconds].every((n) => Number.isFinite(n))) return null;
  return hours * 3600 + minutes * 60 + seconds;
}

/** Strip cue settings and simple tags so the overlay is plain readable text. */
function cueText(lines: string[]): string {
  return lines
    .join(" ")
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function parseVtt(source: string): VttCue[] {
  const cues: VttCue[] = [];
  const blocks = source.replace(/^\uFEFF/, "").split(/\r?\n\r?\n/);
  for (const block of blocks) {
    const lines = block.split(/\r?\n/).map((line) => line.trimEnd());
    const timingIndex = lines.findIndex((line) => line.includes("-->"));
    if (timingIndex < 0) continue;
    const [startRaw, endRaw] = lines[timingIndex]!.split("-->");
    const start = parseTimestamp(startRaw ?? "");
    const end = parseTimestamp((endRaw ?? "").trim().split(/\s+/)[0] ?? "");
    if (start == null || end == null || end <= start) continue;
    const text = cueText(lines.slice(timingIndex + 1).filter((line) => line.trim()));
    if (!text) continue;
    cues.push({ start, end, text });
  }
  return cues;
}

/** Cue covering `timeSec`, or null in a gap. */
export function cueAt(cues: readonly VttCue[], timeSec: number): string | null {
  const t = Math.max(0, timeSec);
  if (cues[0] && t < cues[0].start) return cues[0].text;
  for (const cue of cues) {
    if (t >= cue.start && t < cue.end) return cue.text;
  }
  return null;
}

/**
 * Same as cueAt, but a short gap keeps the line that just finished.
 * Step changes land on a cue start, so the held line cannot belong to the
 * previous step once the clock has moved.
 * The first line also shows during the fraction of a second before it starts,
 * so the caption row is never empty at 0:00.
 */
export function cueAtHoldingGaps(cues: readonly VttCue[], timeSec: number): string | null {
  const direct = cueAt(cues, timeSec);
  if (direct) return direct;
  const t = Math.max(0, timeSec);
  let previous: VttCue | null = null;
  for (const cue of cues) {
    if (cue.start <= t) previous = cue;
    else break;
  }
  if (!previous && cues[0] && cues[0].start < 1) return cues[0].text;
  return previous?.text ?? null;
}

export async function fetchVttCues(src: string): Promise<VttCue[]> {
  const res = await fetch(src);
  if (!res.ok) return [];
  return parseVtt(await res.text());
}
