import { useMemo, useState, useEffect, useRef } from "react";
import { Link, useLocation } from "wouter";
import { useQuery, useMutation } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { StudioPoseDemo } from "@/components/StudioPoseDemo";
import { PoseCardVideo } from "@/components/PoseCardVideo";
import { EmptyState } from "@/components/EmptyState";
import { apiRequest, queryClient } from "@/lib/queryClient";
import { applyFavoriteToggle } from "@/lib/favoriteToggle";
import { ASANAS, CATEGORIES, type Category, type Asana } from "@/data/content";
import { matchesCategoryFilter } from "@/data/poseTaxonomy";
import { audienceChipFromProfileId, type AudienceChip } from "@/data/profiles";
import {
  DEFAULT_AUDIENCE_FILTER,
  libraryFamilyChipCounts,
  matchesAudience,
} from "@/lib/asanaLibraryFilters";
import { studioPoseDemos } from "@/data/studioPoseDemos";
import { hasAiTrainerLesson, TEACHABLE_AI_TRAINER_SLUGS } from "@/data/aiTrainerLessons";
import { useDocumentTitle } from "@/hooks/useDocumentTitle";
import { useProgressiveList } from "@/hooks/useProgressiveList";
import type { FavoriteAsana, UserProfile } from "@shared/schema";
import { Heart, Smile, SlidersHorizontal, ChevronDown, Clapperboard } from "lucide-react";
import { cn } from "@/lib/utils";
import { libraryHoldLabel, libraryHoldSeconds } from "@/lib/libraryHold";
import { difficultyBadgeClass } from "@/lib/difficultyBadge";
import { FadeIn } from "@/components/motion";
import { ScrollRow } from "@/components/ScrollRow";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import { readUrlParam } from "@/lib/hashQuery";

type VideoFilter = "ai" | "studio" | null;

function readVideoFilter(): VideoFilter {
  if (studioPoseDemos.size && readUrlParam("studio") === "1") return "studio";
  const raw = (readUrlParam("ai") || "").toLowerCase();
  return TEACHABLE_AI_TRAINER_SLUGS.length && ["1", "true", "yes"].includes(raw) ? "ai" : null;
}

const LEVELS = ["All", "Beginner", "Intermediate", "Advanced"] as const;
type LevelFilter = (typeof LEVELS)[number];

const TIME_FILTERS = ["Any time", "Under 30s hold", "1 min+"] as const;
type TimeFilter = (typeof TIME_FILTERS)[number];

const PROP_FILTERS = ["Any props", "No props", "Needs block", "Needs strap", "Needs wall"] as const;
type PropFilter = (typeof PROP_FILTERS)[number];

const AUDIENCE_FILTERS = ["All", "Men", "Women", "Pregnancy"] as const;
type AudienceFilter = AudienceChip;

// Does any variation of this asana use the given prop?
function usesProp(a: Asana, prop: string): boolean {
  return Object.values(a.variations).some((v) => v.props.includes(prop));
}
function usesNoProps(a: Asana): boolean {
  return Object.values(a.variations).every((v) => v.props.every((p) => p === "none"));
}

export default function Asanas() {
  useDocumentTitle("Poses · Sadhana");
  const [location] = useLocation();
  const [category, setCategory] = useState<Category | "All">("All");
  const [audience, setAudience] = useState<AudienceFilter>(DEFAULT_AUDIENCE_FILTER);
  const [level, setLevel] = useState<LevelFilter>("All");
  const [time, setTime] = useState<TimeFilter>("Any time");
  const [prop, setProp] = useState<PropFilter>("Any props");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [videoFilter, setVideoFilter] = useState(readVideoFilter);
  const aiVideoOnly = videoFilter === "ai";
  const [filtersOpen, setFiltersOpen] = useState(false);

  // Keep the chip in sync when the practitioner opens a shared video filter.
  useEffect(() => {
    setVideoFilter(readVideoFilter());
  }, [location]);

  const { data: favorites = [] } = useQuery<FavoriteAsana[]>({
    queryKey: ["/api/favorites/asanas"],
  });
  const { data: activeProfileRow } = useQuery<UserProfile | null>({
    queryKey: ["/api/profile/active"],
  });
  const favSet = useMemo(() => new Set(favorites.map((f) => f.slug)), [favorites]);
  const familyChips = useMemo(() => libraryFamilyChipCounts(), []);
  const levelCounts = useMemo(() => {
    const base = ASANAS.filter((a) => matchesAudience(a, audience));
    return {
      All: base.length,
      Beginner: base.filter((a) => a.difficulty === "Beginner").length,
      Intermediate: base.filter((a) => a.difficulty === "Intermediate").length,
      Advanced: base.filter((a) => a.difficulty === "Advanced").length,
    } as Record<LevelFilter, number>;
  }, [audience]);

  const toggleFav = useMutation({
    mutationFn: ({ slug, isFav }: { slug: string; isFav: boolean }) =>
      isFav
        ? apiRequest("DELETE", `/api/favorites/asanas/${slug}`)
        : apiRequest("POST", "/api/favorites/asanas", { slug }),
    onMutate: async ({ slug, isFav }) => {
      await queryClient.cancelQueries({ queryKey: ["/api/favorites/asanas"] });
      const prev = queryClient.getQueryData<FavoriteAsana[]>(["/api/favorites/asanas"]);
      const nextSlugs = applyFavoriteToggle((prev ?? []).map((row) => row.slug), slug, isFav);
      queryClient.setQueryData<FavoriteAsana[]>(
        ["/api/favorites/asanas"],
        nextSlugs.map((item) => prev?.find((row) => row.slug === item) ?? {
          id: -1,
          ownerId: "",
          slug: item,
          createdAt: new Date().toISOString(),
        }),
      );
      return { prev };
    },
    onError: (_error, _vars, context) => {
      if (context?.prev) queryClient.setQueryData(["/api/favorites/asanas"], context.prev);
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: ["/api/favorites/asanas"] }),
  });

  const list = useMemo(() => {
    return ASANAS.filter((a) => {
      if (category !== "All" && !matchesCategoryFilter(a, category)) return false;
      if (level !== "All" && a.difficulty !== level) return false;
      if (time === "Under 30s hold" && libraryHoldSeconds(a) >= 30) return false;
      if (time === "1 min+" && libraryHoldSeconds(a) < 60) return false;
      if (prop === "No props" && !usesNoProps(a)) return false;
      if (prop === "Needs block" && !usesProp(a, "block")) return false;
      if (prop === "Needs strap" && !usesProp(a, "strap")) return false;
      if (prop === "Needs wall" && !usesProp(a, "wall")) return false;
      if (favoritesOnly && !favSet.has(a.slug)) return false;
      if (videoFilter === "studio" && !studioPoseDemos.has(a.slug)) return false;
      if (videoFilter === "ai" && !hasAiTrainerLesson(a.slug)) return false;
      if (!matchesAudience(a, audience)) return false;
      return true;
    });
  }, [category, level, time, prop, favoritesOnly, videoFilter, favSet, audience]);

  const { visible, hasMore, loadMore, visibleCount, total } = useProgressiveList(list, 24);
  const sentinelRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const node = sentinelRef.current;
    if (!node || !hasMore) return;
    const io = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) loadMore();
      },
      { rootMargin: "240px" },
    );
    io.observe(node);
    return () => io.disconnect();
  }, [hasMore, loadMore, visibleCount]);

  const resetFilters = () => {
    setCategory("All");
    setLevel("All");
    setTime("Any time");
    setProp("Any props");
    setFavoritesOnly(false);
    changeVideoFilter(null);
    setAudience(DEFAULT_AUDIENCE_FILTER);
  };

  const changeVideoFilter = (next: VideoFilter) => {
    setVideoFilter(next);
    const url = new URL(window.location.href);
    url.searchParams.delete("ai");
    url.searchParams.delete("studio");
    if (next === "ai") url.searchParams.set("ai", "1");
    if (next === "studio") url.searchParams.set("studio", "1");
    window.history.replaceState(window.history.state, "", url);
  };

  const activeFilterCount = [
    audience !== "All",
    time !== "Any time",
    prop !== "Any props",
  ].filter(Boolean).length;

  const FilterRow = ({
    label,
    options,
    active,
    onSelect,
    group,
  }: {
    label: string;
    options: readonly string[];
    active: string;
    onSelect: (v: any) => void;
    group: string;
  }) => (
    <div className="space-y-1.5">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
        {options.map((o) => (
          <Button
            key={o}
            variant={active === o ? "default" : "outline"}
            onClick={() => onSelect(o)}
            aria-pressed={active === o}
            className={cn(
              "min-h-[44px] cursor-pointer px-3 transition-colors duration-200",
              active === o && "shadow-soft",
            )}
            data-testid={`filter-${group}-${o.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
          >
            {o}
          </Button>
        ))}
      </div>
    </div>
  );

  return (
    <FadeIn className="space-y-6">
      <header className="space-y-1">
        <h1 className="font-serif text-3xl font-semibold tracking-tight">Poses</h1>
        {videoFilter === "studio" && <h2 className="text-lg font-semibold">Video previews</h2>}
        <p className="text-muted-foreground">
          {videoFilter === "studio"
            ? "Tap a video to watch. These AI video previews have not been reviewed by a yoga instructor."
            : `${CATEGORIES.length} families, ${ASANAS.length} poses. Tap any card to explore the full guide.`}
        </p>
      </header>

      <div className="space-y-3" data-testid="asana-library-quick-filters">
        <ScrollRow label="Pose families" testId="chip-row-families">
          {familyChips.map((chip) => (
            <Button
              key={chip.id}
              size="sm"
              variant={category === chip.id ? "default" : "outline"}
              onClick={() => setCategory(chip.id)}
              aria-pressed={category === chip.id}
              className={cn(
                "min-h-11 shrink-0 snap-start cursor-pointer gap-1.5 rounded-full px-3 transition-colors duration-200",
                category === chip.id && "shadow-soft",
              )}
              data-testid={`chip-family-${String(chip.id).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`}
            >
              <span>{chip.label}</span>
              <span className="tabular-nums text-xs">{chip.count}</span>
            </Button>
          ))}
        </ScrollRow>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Level">
          {LEVELS.map((l) => (
            <Button
              key={l}
              size="sm"
              variant={level === l ? "default" : "outline"}
              onClick={() => setLevel(l)}
              aria-pressed={level === l}
              className={cn(
                "min-h-11 cursor-pointer gap-1.5 rounded-full px-3 transition-colors duration-200",
                level === l && "shadow-soft",
              )}
              data-testid={`chip-level-${l.toLowerCase()}`}
            >
              <span>{l}</span>
              <span className="tabular-nums text-xs">{levelCounts[l]}</span>
            </Button>
          ))}
        </div>
      </div>

      <Collapsible open={filtersOpen} onOpenChange={setFiltersOpen}>
        <div className="flex flex-wrap items-center gap-3">
          <CollapsibleTrigger asChild>
            <Button
              variant={filtersOpen || activeFilterCount > 0 ? "default" : "outline"}
              className="min-h-[44px] cursor-pointer gap-1.5 transition-colors duration-200"
              aria-expanded={filtersOpen}
              aria-controls="asana-library-filters"
              data-testid="button-library-filter"
            >
              <SlidersHorizontal className="h-4 w-4" />
              More filters
              {activeFilterCount > 0 && (
                <span
                  className="rounded-full bg-background/30 px-1.5 text-xs tabular-nums"
                  data-testid="filter-active-count"
                >
                  {activeFilterCount}
                </span>
              )}
              <ChevronDown
                className={cn("h-4 w-4 transition-transform duration-200", filtersOpen && "rotate-180")}
              />
            </Button>
          </CollapsibleTrigger>
          <Button
            variant={favoritesOnly ? "default" : "outline"}
            onClick={() => setFavoritesOnly((v) => !v)}
            className="min-h-[44px] cursor-pointer gap-1.5 transition-colors duration-200"
            aria-pressed={favoritesOnly}
            data-testid="filter-favorites"
          >
            <Heart className={cn("h-4 w-4", favoritesOnly && "fill-current")} />
            Favorites
            {favorites.length > 0 && (
              <span className="ml-1 rounded-full bg-background/30 px-1.5 text-xs tabular-nums">
                {favorites.length}
              </span>
            )}
          </Button>
          {studioPoseDemos.size > 0 && (
            <Button
              type="button"
              variant={videoFilter === "studio" ? "default" : "outline"}
              onClick={() => changeVideoFilter(videoFilter === "studio" ? null : "studio")}
              className="min-h-11 gap-1.5"
              aria-pressed={videoFilter === "studio"}
              data-testid="filter-studio-video"
            >
              <Clapperboard className="h-4 w-4" />
              Video previews
              <span className="ml-1 rounded-full bg-background/30 px-1.5 text-xs tabular-nums">
                {studioPoseDemos.size}
              </span>
            </Button>
          )}
          {TEACHABLE_AI_TRAINER_SLUGS.length > 0 && (
            <Button
              type="button"
              variant={aiVideoOnly ? "default" : "outline"}
              onClick={() => changeVideoFilter(aiVideoOnly ? null : "ai")}
              className="min-h-[44px] cursor-pointer gap-1.5 transition-colors duration-200"
              aria-pressed={aiVideoOnly}
              data-testid="filter-ai-video"
            >
              <Clapperboard className="h-4 w-4" />
              With AI video
              <span className="ml-1 rounded-full bg-background/30 px-1.5 text-xs tabular-nums">
                {TEACHABLE_AI_TRAINER_SLUGS.length}
              </span>
            </Button>
          )}
          <Badge variant="secondary" className="tabular-nums" data-testid="chip-pose-count">
            {list.length === ASANAS.length
              ? `Showing all ${ASANAS.length}`
              : `Showing ${list.length} of ${ASANAS.length}`}
          </Badge>
        </div>

        <CollapsibleContent className="overflow-hidden">
          <div id="asana-library-filters" className="surface-inset mt-4 space-y-4 p-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs text-muted-foreground">
                Looking for kids stories?{" "}
                <Link href="/kids" className="inline-flex items-center gap-1 text-primary hover:underline">
                  <Smile className="h-3.5 w-3.5" /> Open Kids
                </Link>
              </p>
              {activeFilterCount > 0 && (
                <Button
                  variant="ghost"
                  className="min-h-11 cursor-pointer"
                  onClick={resetFilters}
                  data-testid="button-clear-filters-panel"
                >
                  Clear filters
                </Button>
              )}
            </div>
            <FilterRow
              label="Audience"
              options={AUDIENCE_FILTERS}
              active={audience}
              onSelect={setAudience}
              group="audience"
            />
            {audience !== "All" && (
              <p className="text-xs text-muted-foreground" data-testid="audience-filter-hint">
                Showing {audience.toLowerCase()} practice poses
                {activeProfileRow?.profileId &&
                audienceChipFromProfileId(activeProfileRow.profileId) === audience
                  ? " from your active path"
                  : ""}
                .
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Family and level chips above stay in view. Use these for audience, hold time, and props.
            </p>
            <FilterRow label="Hold time" options={TIME_FILTERS} active={time} onSelect={setTime} group="time" />
            <FilterRow label="Props" options={PROP_FILTERS} active={prop} onSelect={setProp} group="props" />
          </div>
        </CollapsibleContent>
      </Collapsible>

      {list.length === 0 ? (
        <EmptyState
          variant={favoritesOnly ? "favorites" : "search"}
          title={
            favoritesOnly
              ? "No favorites yet"
              : "No poses match these filters yet"
          }
          description={
            favoritesOnly
              ? "Heart poses in the library to build a shortlist you can practice anytime."
              : "Try removing a filter — your perfect pose is in here somewhere."
          }
          testId="empty-asanas"
        >
          {favoritesOnly ? (
            <Button
              variant="outline"
              className="min-h-11 cursor-pointer"
              onClick={() => setFavoritesOnly(false)}
              data-testid="button-browse-all-from-fav"
            >
              Browse all poses
            </Button>
          ) : (
            <Button variant="outline" className="min-h-11 cursor-pointer" onClick={resetFilters} data-testid="button-clear-filters">
              Clear filters
            </Button>
          )}
        </EmptyState>
      ) : (
        <>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visible.map((a, cardIndex) => {
            const isFav = favSet.has(a.slug);
            // content-visibility:auto skipped painting the last in-view card
            // (Downward-Facing Dog on the AI grid) and left its gray skeleton.
            const aboveFold = !!videoFilter || cardIndex < 6;
            return (
              <Card
                key={a.slug}
                className={cn(
                  "group relative h-full overflow-hidden shadow-soft transition-shadow hover:shadow-soft-lg hover-elevate",
                  !aboveFold && "[content-visibility:auto] [contain-intrinsic-size:auto_540px]",
                )}
                data-testid={`card-asana-${a.slug}`}
              >
                {/* Favorite toggle */}
                <button
                  type="button"
                  onClick={(e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    toggleFav.mutate({ slug: a.slug, isFav });
                  }}
                  className="absolute right-3 top-3 z-10 flex h-11 w-11 cursor-pointer items-center justify-center rounded-full bg-background/85 text-foreground shadow-soft backdrop-blur transition-colors duration-200 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                  aria-label={isFav ? `Remove ${a.english} from favorites` : `Add ${a.english} to favorites`}
                  aria-pressed={isFav}
                  data-testid={`button-favorite-${a.slug}`}
                >
                  <Heart className={cn("h-5 w-5", isFav ? "fill-primary text-primary" : "text-muted-foreground")} />
                </button>

                {videoFilter === "studio" ? (
                  <>
                    <StudioPoseDemo slug={a.slug} english={a.english} embedded />
                    <Link
                      href={`/asanas/${a.slug}`}
                      className="flex min-h-11 items-center border-t border-border/60 px-4 py-1 text-sm font-medium text-primary hover:underline"
                    >
                      View {a.english} guide
                    </Link>
                  </>
                ) : (
                  <Link href={`/asanas/${a.slug}`} className="block cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
                    <div>
                      <div className="relative">
                        <PoseCardVideo
                          slug={a.slug}
                          alt={a.imageAlt}
                          priority={aboveFold}
                          large
                          testId={`asana-thumb-${a.slug}`}
                        />
                        {studioPoseDemos.has(a.slug) && (
                          <Badge
                            className="absolute left-3 top-3 z-[2] gap-1 bg-background/90 text-foreground shadow-soft backdrop-blur"
                            data-testid={`badge-studio-video-${a.slug}`}
                          >
                            <Clapperboard className="h-3.5 w-3.5" aria-hidden />
                            Video preview
                          </Badge>
                        )}
                        {hasAiTrainerLesson(a.slug) && (
                          <Badge
                            className="absolute left-3 top-3 z-[2] gap-1 bg-background/90 text-foreground shadow-soft backdrop-blur"
                            data-testid={`badge-ai-video-${a.slug}`}
                          >
                            <Clapperboard className="h-3.5 w-3.5" aria-hidden />
                            AI video
                          </Badge>
                        )}
                      </div>
                      <CardContent className="space-y-2 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="font-serif text-lg leading-tight">{a.english}</h3>
                            <p className="text-sm italic text-muted-foreground">{a.sanskrit}</p>
                          </div>
                          <Badge variant="outline" className={`shrink-0 ${difficultyBadgeClass(a.difficulty)}`}>
                            {a.difficulty}
                          </Badge>
                        </div>
                        {a.bestFor[0] && (
                          <p className="truncate text-xs text-primary/90" data-testid={`asana-best-for-${a.slug}`}>
                            Best for · {a.bestFor[0]}
                          </p>
                        )}
                        <div className="flex items-center justify-between text-sm text-muted-foreground">
                          <span>{a.category}</span>
                          <span data-testid={`asana-hold-${a.slug}`}>{libraryHoldLabel(a)}</span>
                        </div>
                      </CardContent>
                    </div>
                  </Link>
                )}
              </Card>
            );
          })}
        </div>
        {hasMore && (
          <div ref={sentinelRef} className="flex justify-center py-6">
            <Button
              variant="outline"
              className="min-h-11 cursor-pointer"
              onClick={loadMore}
              data-testid="button-load-more-poses"
            >
              Show more poses ({visibleCount} of {total})
            </Button>
          </div>
        )}
        </>
      )}
    </FadeIn>
  );
}
