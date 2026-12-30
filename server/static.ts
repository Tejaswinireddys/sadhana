import { billingEnabled } from "./publicConfig";
import express from "express";
import type { Express } from "express";
import fs from "node:fs";
import path from "node:path";
import { brandPublicHtml, publicAppOrigin, robotsTxt } from "./publicUrl";
import { sendJson404 } from "./json404";
import { mountStaticMedia } from "./mountStaticMedia";
import { servesWelcomeHtml } from "./welcomeEntry";
import { aliasRouteTarget } from "../client/src/lib/routeAliases";
import { classPageHead, classPageStatus, missingClassPageHead, resolveClassPage, type PageHead } from "./classPages";
import { classThumbnailSigningAvailable } from "./muxPlayback";
import { storage } from "./storage";
import { poseMediaCacheControl } from "../shared/poseMediaVersion";

const ONE_YEAR_SECONDS = 31_536_000;
const ONE_DAY_SECONDS = 86_400;
/** Pose catalog illustrations (full + thumbs) change rarely; 7d cuts repeat /asanas weight. */
const POSE_IMAGE_SECONDS = 604_800;
const FONT_EXT = /\.(woff2?|ttf|otf|eot)$/i;
const IMAGE_EXT = /\.(webp|png|jpe?g|svg)$/i;
const MEDIA_EXT = /\.(mp4|webm|m3u8|vtt)$/i;

/**
 * Cache-Control for a file served from dist/public, given its path relative to
 * that directory, or undefined to keep express.static's default (revalidate
 * via ETag).
 *
 * Vite emits every JS/CSS/font/image it bundles to `assets/` with a content
 * hash in the name, so a changed file is a new URL and the old one can be
 * cached forever. Self-hosted fonts get the same year-long lifetime but not
 * `immutable` unless hashed — a font in public/ keeps its name when replaced.
 * Pose catalog images, clips, and captions keep stable names when a file is
 * replaced. A request with `?v=<content hash>` can cache for a week; a bare
 * path revalidates with the ETag so a returning visitor is not pinned to the
 * previous poster. Other unhashed public images (kids, posters) keep a day.
 * The service worker must always be fresh or a broken one can pin a release.
 */
export function staticCacheControl(relativePath: string, search?: string): string | undefined {
  const normalized = relativePath.split(path.sep).join("/").replace(/^\/+/, "");
  if (normalized === "robots.txt" || normalized === "sw.js") return "no-store";
  if (normalized.startsWith("assets/")) return `public, max-age=${ONE_YEAR_SECONDS}, immutable`;
  if (FONT_EXT.test(normalized)) return `public, max-age=${ONE_YEAR_SECONDS}`;
  const poseCache = poseMediaCacheControl(`/${normalized}`, search);
  if (poseCache) return poseCache;
  if (normalized.startsWith("poses/") && IMAGE_EXT.test(normalized)) {
    return `public, max-age=${POSE_IMAGE_SECONDS}`;
  }
  if (IMAGE_EXT.test(normalized)) return `public, max-age=${ONE_DAY_SECONDS}`;
  // Kids clips keep a week: they are not swapped in place the way pose media is.
  if (
    MEDIA_EXT.test(normalized) &&
    (normalized.startsWith("videos/") || normalized.startsWith("captions/"))
  ) {
    return `public, max-age=${POSE_IMAGE_SECONDS}`;
  }
  return undefined;
}

/** Query string from an Express request URL, including the leading `?`. */
export function requestSearch(req: { originalUrl?: string; url?: string } | undefined): string {
  const raw = req?.originalUrl || req?.url || "";
  const q = raw.indexOf("?");
  return q >= 0 ? raw.slice(q) : "";
}

function sendBrandedHtml(res: express.Response, filePath: string, status = 200, pathname = "/", page?: PageHead | null) {
  const html = brandPublicHtml(fs.readFileSync(filePath, "utf-8"), publicAppOrigin(), pathname, page);
  res.setHeader("Cache-Control", "no-cache");
  res.setHeader("X-Sadhana-Shell", filePath.endsWith(`${path.sep}welcome.html`) ? "welcome" : "app");
  res.status(status).setHeader("Content-Type", "text/html; charset=utf-8").send(html);
}

/**
 * First path segment of every client-side route in App.tsx. Anything else
 * falling through to the SPA shell is a genuinely unknown URL, not a page
 * the router will match — it should still render the app's own branded
 * "not found" screen (so a person hitting a stale link sees the same UI),
 * but the HTTP status needs to say 404 so crawlers/uptime monitors don't
 * index or alert on it as a real page.
 */
const KNOWN_TOP_LEVEL_SEGMENTS = new Set([
  "",
  "register",
  "welcome",
  "start",
  "analytics",
  "asanas",
  "pathways",
  "classes",
  "practice",
  "guided",
  "trainer",
  "breathing",
  "meditation",
  "eight-limbs",
  "affirmations",
  "journal",
  "profiles",
  "builder",
  "kids",
  "search",
  "settings",
  "account",
  "verify",
  "privacy",
  "terms",
  "health-disclaimer",
  "plus",
  "cancel",
  "challenges",
  "adaptive",
  "pose-coach",
  "help",
  "instructor",
  "instructors",
  "teachers",
  "household",
  "corporate",
  "design-system",
]);

/**
 * A path the client renders as a real page: a known first segment, or an
 * exact alias (`/login`, `/signup`, `/today`, `/meditate`, `/library`) that
 * `main.tsx` rewrites before the router runs.
 */
export function isKnownAppRoute(pathname: string): boolean {
  if (aliasRouteTarget(pathname)) return true;
  const first = pathname.split("/").filter(Boolean)[0] ?? "";
  return KNOWN_TOP_LEVEL_SEGMENTS.has(first);
}

function requestPathname(req: { originalUrl?: string; url?: string; path?: string }): string {
  const raw = req.originalUrl || req.url || req.path || "";
  return raw.split("?")[0] || "";
}

/** Prefixes that must never resolve to the SPA shell. */
function isNonSpaPrefix(pathname: string): boolean {
  return (
    pathname === "/api" ||
    pathname.startsWith("/api/") ||
    pathname.startsWith("/v1/") ||
    pathname.startsWith("/audio/") ||
    pathname.startsWith("/voice/") ||
    pathname === "/audio" ||
    pathname === "/voice"
  );
}

/** Where the SPA fallback looks up class pages; tests pass a fixture store. */
export type ClassPageStore = Parameters<typeof classPageStatus>[1];

/**
 * The HTTP status for the app shell at `pathname`: known routes are 200,
 * unknown ones 404, and a class detail page is 200 only while that class is
 * published (see `classPageStatus`).
 */
export async function spaStatus(pathname: string, classes: ClassPageStore): Promise<number> {
  return (await classPageStatus(pathname, classes)) ?? (isKnownAppRoute(pathname) ? 200 : 404);
}

/**
 * `spaStatus`, plus the `<head>` for the page when it is a published class.
 * One class lookup answers both, so a 404 can never carry a class's tags and a
 * real class can never be served with the generic ones. A class-shaped 404
 * gets the not-found head instead of a canonical URL for the missing slug.
 * Shared by the production fallback below and the dev (Vite) one.
 */
export async function spaPage(
  pathname: string,
  classes: ClassPageStore,
  signedThumbnails: () => boolean = classThumbnailSigningAvailable,
): Promise<{ status: number; head: PageHead | null }> {
  const classPage = await resolveClassPage(pathname, classes);
  if (!classPage) return { status: isKnownAppRoute(pathname) ? 200 : 404, head: null };
  if (classPage.status === 404) return { status: 404, head: missingClassPageHead() };
  const head = classPage.row
    ? classPageHead(classPage.row, publicAppOrigin(), { signedThumbnails: signedThumbnails() })
    : null;
  return { status: classPage.status, head };
}

/** `distPath` defaults to the built client next to dist/index.cjs; tests pass a fixture. */
export function serveStatic(
  app: Express,
  distPath = path.resolve(__dirname, "public"),
  // A getter: `storage` is assigned by initStorage() after this module loads.
  classStore: () => ClassPageStore = () => storage,
) {
  if (!fs.existsSync(distPath)) {
    throw new Error(
      `Could not find the build directory: ${distPath}, make sure to build the client first`,
    );
  }

  const indexPath = path.resolve(distPath, "index.html");
  const welcomePath = path.resolve(distPath, "welcome.html");
  const sendSpaHtml = (req: express.Request, res: express.Response, pathname: string, status = 200, page?: PageHead | null) => {
    const isWelcome = servesWelcomeHtml(pathname, req.headers.cookie);
    // `/` serves welcome.html or index.html from the same URL depending on cookies.
    if (pathname === "/") res.vary("Cookie");
    sendBrandedHtml(res, isWelcome ? welcomePath : indexPath, status, pathname, page);
  };

  // The built index.html still contains __PUBLIC_APP_ORIGIN__; only branded
  // responses may leave the server. Bookmarks and crawlers that hit the file
  // directly are sent to `/`.
  app.get("/index.html", (_req, res) => {
    res.redirect(301, "/");
  });

  app.get("/robots.txt", (_req, res) => {
    res.status(200).type("text/plain").send(robotsTxt(publicAppOrigin()));
  });

  // /audio + /voice before general static so missing files get JSON 404s.
  mountStaticMedia(app);

  app.use(
    express.static(distPath, {
      index: false,
      fallthrough: true,
      // `/kids` is a client route. The `kids/` image folder would otherwise
      // 301 it to `/kids/`, which is not the canonical URL.
      redirect: false,
      setHeaders(res, filePath) {
        const cacheControl = staticCacheControl(
          path.relative(distPath, filePath),
          requestSearch(res.req),
        );
        if (cacheControl) res.setHeader("Cache-Control", cacheControl);
      },
    }),
  );

  app.get("/welcome", (req, res) => sendSpaHtml(req, res, "/welcome"));
  app.get("/", (req, res) => sendSpaHtml(req, res, "/"));

  app.use("/{*path}", async (req, res) => {
    const pathname = requestPathname(req);
    if (pathname === "/design-system" || pathname.startsWith("/analytics/")) {
      res.setHeader("X-Robots-Tag", "noindex");
      sendSpaHtml(req, res, pathname, 404);
      return;
    }
    // /cancel stays reachable (renewal emails, bookmarks) and explains that Plus
    // is waitlist-only while billing is off — just not indexed until it is sold.
    if (!billingEnabled() && (pathname === "/cancel" || pathname.startsWith("/cancel/"))) {
      res.setHeader("X-Robots-Tag", "noindex");
    }
    if (isNonSpaPrefix(pathname)) {
      sendJson404(res);
      return;
    }
    if (path.extname(pathname)) {
      // Missing static asset (image/video/font) — empty 404 so onError fires.
      res.status(404).end();
      return;
    }
    const page = await spaPage(pathname, classStore());
    sendSpaHtml(req, res, pathname, page.status, page.head);
  });
}
