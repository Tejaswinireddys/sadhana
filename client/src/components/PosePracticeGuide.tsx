import { Card, CardContent } from "@/components/ui/card";
import { Tag } from "@/components/ds/Tag";
import { BENEFIT_REVIEW_NOTE, poseHasUnreviewedClaims } from "@/lib/benefitClaims";
import type { PosePracticeGuide } from "@/lib/posePracticeGuide";
import type { Asana } from "@/data/content";
import { Heart, Sparkles } from "lucide-react";
import { Link } from "wouter";

export function PoseWhyUsageCard({
  asana,
  guide,
}: {
  asana: Asana;
  guide: PosePracticeGuide;
}) {
  return (
    <Card className="border-primary/20 shadow-soft" data-testid="card-why-usage">
      <CardContent className="space-y-3 p-3">
        <h2 className="flex items-center gap-2 font-serif text-base">
          <Heart className="h-4 w-4 text-primary" aria-hidden />
          Why this pose
        </h2>
        <p className="text-sm leading-snug text-foreground/90" data-testid="pose-why">
          {guide.why}
        </p>
        <div>
          <p className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            <Sparkles className="h-3.5 w-3.5" aria-hidden /> Benefits
          </p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs leading-snug text-foreground/90">
            {guide.benefits.map((benefit) => (
              <li key={benefit}>{benefit}</li>
            ))}
          </ul>
          {poseHasUnreviewedClaims(asana) && (
            <p className="mt-1 text-xs leading-snug text-muted-foreground" data-testid="benefit-review-note">
              {BENEFIT_REVIEW_NOTE}
            </p>
          )}
        </div>
        {guide.when.length > 0 && (
          <div data-testid="card-best-for">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
              When to use it
            </p>
            <div className="mt-1 flex flex-wrap gap-2" data-testid="best-for-row">
              {guide.when.map((item, i) => (
                <Link
                  key={item}
                  href={`/search?q=${encodeURIComponent(item)}`}
                  className="inline-flex min-h-11 items-center"
                >
                  <Tag
                    tone="outline"
                    className="cursor-pointer px-3 py-2 text-sm font-normal underline-offset-2 hover:underline"
                    data-testid={`best-for-${i}`}
                  >
                    {item}
                  </Tag>
                </Link>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}

export function PoseHowToComplete({
  slug,
  guide,
  levelLabel,
}: {
  slug: string;
  guide: PosePracticeGuide;
  levelLabel?: string | null;
}) {
  return (
    <section className="space-y-2" aria-labelledby="how-heading" data-testid="pose-how-to-complete">
      <h2 id="how-heading" className="font-serif text-lg">
        How to complete
        {levelLabel ? (
          <span className="ml-2 text-sm font-sans font-normal text-muted-foreground">
            ({levelLabel} variation)
          </span>
        ) : null}
      </h2>
      <ol className="space-y-2">
        {guide.phases.map((phase, phaseIndex) => (
          <li
            key={phase.id}
            className="rounded-xl border border-border bg-card px-3 py-2"
            data-testid={`pose-phase-${phase.id}`}
          >
            <p className="flex items-center gap-2 text-sm font-medium">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary font-serif text-xs text-primary-foreground">
                {phaseIndex + 1}
              </span>
              {phase.title}
            </p>
            <ul className="mt-1.5 space-y-1.5 pl-8">
              {phase.lines.map((line, i) => (
                <li
                  key={`${phase.id}-${i}`}
                  className="list-disc text-xs leading-snug text-foreground/90"
                  data-testid={phase.id === "enter" ? `step-${slug}-${i}` : undefined}
                >
                  {line}
                </li>
              ))}
            </ul>
          </li>
        ))}
      </ol>
    </section>
  );
}
