/**
 * Compact teaching tips for guided practice — opens as a bottom sheet so
 * practitioners can glance at form / breath / watch-outs without leaving flow.
 *
 * Uses an in-place overlay (not a portaled Sheet) so it stacks correctly above
 * the full-screen GuidedSession chrome.
 */
import { useMemo, useState } from "react";
import type { Asana, Difficulty } from "@/data/content";
import { mirrorCue } from "@/lib/poseLesson";
import { buildPoseExplanation } from "@/lib/poseExplanation";
import { Button } from "@/components/ui/button";
import { TeachTopicTabs } from "@/components/TeachTopicTabs";
import {
  Lightbulb,
  Wind,
  Target,
  AlertTriangle,
  Heart,
  AlignCenter,
  X,
} from "lucide-react";

type TipTab = "form" | "breath" | "align" | "watch" | "feel";

const TABS: { id: TipTab; label: string; icon: typeof Target }[] = [
  { id: "form", label: "Form", icon: Target },
  { id: "breath", label: "Breath", icon: Wind },
  { id: "align", label: "Align", icon: AlignCenter },
  { id: "watch", label: "Watch outs", icon: AlertTriangle },
  { id: "feel", label: "Feel it", icon: Heart },
];

type PoseTipsSheetProps = {
  asana: Asana | null | undefined;
  open: boolean;
  practicePaused?: boolean;
  side?: 1 | 2;
  /** The level being practiced. Defaults to the pose's own difficulty. */
  difficulty?: Difficulty;
  onOpenChange: (open: boolean) => void;
};

const SEVERITY_WORD = { avoid: "Avoid", modify: "Modify", caution: "Caution" } as const;

/**
 * The same cautions the pose page lists. This tab only showed what was left
 * after removing them, so mid-practice "Avoid: glaucoma" read as "move within a
 * comfortable range".
 */
function watchOutLines(asana: Asana, rest: string[]): string[] {
  const order = ["avoid", "modify", "caution"] as const;
  const listed = order.flatMap((severity) =>
    asana.avoidIf
      .filter((row) => row.severity === severity)
      .map((row) => `${SEVERITY_WORD[severity]}: ${row.condition}`),
  );
  return [...listed, ...rest];
}

export function PoseTipsSheet({ asana, open, onOpenChange, practicePaused = false, side = 1, difficulty }: PoseTipsSheetProps) {
  const [tab, setTab] = useState<TipTab>("form");
  const expl = useMemo(
    () => (asana ? buildPoseExplanation(asana, difficulty) : null),
    [asana, difficulty],
  );

  if (!open || !asana || !expl) return null;

  const body =
    tab === "form"
      ? expl.formCues
      : tab === "breath"
        ? [expl.breathCue]
        : tab === "align"
          ? expl.alignmentTips
          : tab === "watch"
            ? watchOutLines(asana, expl.watchOuts)
            : expl.feelIt;

  return (
    <div
      className="absolute inset-0 z-20 flex flex-col justify-end bg-background/55 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pose-tips-title"
      data-testid="pose-tips-sheet"
      onClick={() => onOpenChange(false)}
    >
      <div
        className="max-h-[78vh] overflow-y-auto rounded-t-2xl border-t border-border bg-card p-5 shadow-soft-lg animate-fade-in"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-3 flex items-start justify-between gap-3">
          <div>
            <h2 id="pose-tips-title" className="font-serif text-xl">
              {asana.english}
            </h2>
            <p className="text-sm italic text-muted-foreground">
              {asana.sanskrit} · pose tips
            </p>
          </div>
          <button
            type="button"
            onClick={() => onOpenChange(false)}
            className="inline-flex h-11 w-11 min-h-11 min-w-11 items-center justify-center rounded-full text-muted-foreground hover:bg-accent hover:text-foreground"
            aria-label="Close pose tips"
            data-testid="button-close-pose-tips"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {practicePaused && (
          <div className="mb-4 space-y-3 rounded-xl bg-muted p-3" data-testid="guided-adjustment">
            <p className="text-sm font-medium">Practice paused — take the time you need.</p>
            <p className="text-sm">{side === 2 ? mirrorCue(expl.modification) : expl.modification}</p>
            <Button className="min-h-11" onClick={() => onOpenChange(false)}>Back to practice</Button>
          </div>
        )}

        <TeachTopicTabs
          tabs={TABS}
          tab={tab}
          onTab={(id) => setTab(id as TipTab)}
          idPrefix="pose-tips"
          tabTestIdPrefix="pose-tips-tab-"
          panelTestIdPrefix="pose-tips-panel-"
          listClassName="pb-2"
          panelClassName="mt-3"
        >
          <ul className="space-y-3 pb-2">
            {body.map((line, i) => (
              <li key={i} className="flex gap-2 text-sm leading-relaxed">
                <span
                  className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-primary"
                  aria-hidden
                />
                {side === 2 ? mirrorCue(line) : line}
              </li>
            ))}
          </ul>
        </TeachTopicTabs>
      </div>
    </div>
  );
}

/** Compact trigger button for the practice chrome. */
export function PoseTipsTrigger({
  onClick,
  className,
}: {
  onClick: () => void;
  className?: string;
}) {
  return (
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={onClick}
      className={className}
      aria-label="Open pose explanation tips"
      title="Pose tips — form, breath, alignment"
      data-testid="button-pose-tips"
    >
      <Lightbulb className="h-5 w-5" />
    </Button>
  );
}
