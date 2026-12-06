import { asanaBySlug } from "../client/src/data/content";
import {
  buildUnderstandableVideoPrompt,
  buildVideoNarrationScript,
} from "../server/geminiVideo";

export function buildNarrationScriptForDryRun(slug: string): string | null {
  const a = asanaBySlug(slug);
  return a ? buildVideoNarrationScript(a) : null;
}

export function dryRunList(slugs: string[], targetDurationSec: number, withNarration: boolean) {
  const sample = slugs.slice(0, 3).map((slug) => {
    const a = asanaBySlug(slug);
    return a
      ? {
          slug,
          english: a.english,
          videoPromptPreview: buildUnderstandableVideoPrompt(a).slice(0, 180) + "...",
          narrationPreview: buildVideoNarrationScript(a).slice(0, 180) + "...",
        }
      : { slug };
  });
  return {
    dryRun: true,
    totalPending: slugs.length,
    targetDurationSec,
    withNarration,
    models: {
      video: "gemini-omni-1.2-flash",
      narrationTts: "gemini-3.8-flash-tts",
    },
    sample,
  };
}
