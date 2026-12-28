/**
 * Per-pose streaming playback IDs.
 *
 * Sources (first match wins for reads after merge):
 *   1. Postgres `pose_media` table (when DATABASE_URL is set)
 *   2. In-memory map (always)
 *   3. Seed file `.data/pose-stream-ids.json` + env POSE_STREAM_IDS_JSON
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { pool } from "./storage";
import { streamProvider, type StreamProvider } from "./streamConfig";

export type PoseMediaRow = {
  slug: string;
  playbackId: string;
  assetId?: string | null;
  playbackPolicy?: "public" | "signed";
  captionsUrl?: string | null;
  provider: StreamProvider | null;
  updatedAt: string;
};

const memory = new Map<string, PoseMediaRow>();
let seedLoaded = false;

/** Public pose-media lookups hit Postgres on every request; a short TTL cuts that. */
const PLAYBACK_CACHE_MS = 60_000;
const playbackCache = new Map<string, { expiresAt: number; row: PoseMediaRow | null }>();

export function invalidatePosePlaybackCache(slug?: string) {
  if (slug) playbackCache.delete(slug);
  else playbackCache.clear();
}

function seedPath(): string {
  return resolve(process.cwd(), ".data", "pose-stream-ids.json");
}

function loadSeeds() {
  if (seedLoaded) return;
  seedLoaded = true;

  // Env: {"tadasana":"playback-id", ...} or {"tadasana":{"playbackId":"...","provider":"bunny"}}
  const envJson = process.env.POSE_STREAM_IDS_JSON?.trim();
  if (envJson) {
    try {
      mergeSeedObject(JSON.parse(envJson) as Record<string, unknown>);
    } catch (e) {
      console.warn("[stream] POSE_STREAM_IDS_JSON parse failed", e);
    }
  }

  const file = seedPath();
  if (existsSync(file)) {
    try {
      mergeSeedObject(JSON.parse(readFileSync(file, "utf-8")) as Record<string, unknown>);
    } catch (e) {
      console.warn("[stream] pose-stream-ids.json parse failed", e);
    }
  }
}

function mergeSeedObject(obj: Record<string, unknown>) {
  const now = new Date().toISOString();
  for (const [slug, value] of Object.entries(obj)) {
    if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/i.test(slug)) continue;
    let playbackId = "";
    let provider: StreamProvider | null = null;
    let captionsUrl: string | null = null;
    let assetId: string | null = null;
    let playbackPolicy: "public" | "signed" = "public";
    if (typeof value === "string") {
      playbackId = value.trim();
    } else if (value && typeof value === "object") {
      const v = value as { playbackId?: string; id?: string; provider?: string; assetId?: string; playbackPolicy?: string; captionsUrl?: string };
      playbackId = String(v.playbackId || v.id || "").trim();
      captionsUrl = v.captionsUrl || null;
      assetId = v.assetId || null;
      playbackPolicy = v.playbackPolicy === "signed" ? "signed" : "public";
      const p = String(v.provider || "").toLowerCase();
      if (p === "bunny" || p === "mux" || p === "cloudflare") provider = p;
    }
    if (!playbackId) continue;
    if (!memory.has(slug)) {
      memory.set(slug, { slug, playbackId, provider, captionsUrl, assetId, playbackPolicy, updatedAt: now });
    }
  }
}

async function ensureTable() {
  if (!pool) return;
  await pool.query(`
    CREATE TABLE IF NOT EXISTS pose_media (
      id SERIAL PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      playback_id TEXT NOT NULL,
      provider TEXT,
      updated_at TEXT NOT NULL
    );
    ALTER TABLE pose_media ADD COLUMN IF NOT EXISTS captions_url TEXT;
    ALTER TABLE pose_media ADD COLUMN IF NOT EXISTS asset_id TEXT;
    ALTER TABLE pose_media ADD COLUMN IF NOT EXISTS playback_policy TEXT NOT NULL DEFAULT 'public';
    CREATE UNIQUE INDEX IF NOT EXISTS pose_media_slug_idx ON pose_media (slug);
  `);
}

let tableReady: Promise<void> | null = null;
function ready(): Promise<void> {
  loadSeeds();
  if (!tableReady) {
    tableReady = ensureTable().catch((e) => {
      console.warn("[stream] pose_media table ensure failed", e);
    });
  }
  return tableReady;
}

export async function getPosePlayback(
  slug: string,
): Promise<PoseMediaRow | null> {
  await ready();
  const cached = playbackCache.get(slug);
  if (cached && cached.expiresAt > Date.now()) return cached.row;
  const row = await readPosePlayback(slug);
  playbackCache.set(slug, { expiresAt: Date.now() + PLAYBACK_CACHE_MS, row });
  return row;
}

async function readPosePlayback(
  slug: string,
): Promise<PoseMediaRow | null> {
  if (pool) {
    try {
      const r = await pool.query<{
        slug: string;
        playback_id: string;
        asset_id: string | null;
        playback_policy: "public" | "signed";
        captions_url: string | null;
        provider: string | null;
        updated_at: string;
      }>("SELECT slug, playback_id, provider, captions_url, asset_id, playback_policy, updated_at FROM pose_media WHERE slug = $1 LIMIT 1", [
        slug,
      ]);
      const row = r.rows[0];
      if (row) {
        const provider =
          row.provider === "bunny" || row.provider === "mux" || row.provider === "cloudflare"
            ? row.provider
            : null;
        return {
          slug: row.slug,
          playbackId: row.playback_id,
          assetId: row.asset_id,
          playbackPolicy: row.playback_policy,
          captionsUrl: row.captions_url,
          provider,
          updatedAt: row.updated_at,
        };
      }
    } catch {
      /* fall through to memory */
    }
  }
  return memory.get(slug) ?? null;
}

export async function upsertPosePlayback(
  slug: string,
  playbackId: string,
  provider: StreamProvider | null = null,
  captionsUrl: string | null = null,
  mux: { assetId?: string | null; playbackPolicy?: "public" | "signed" } = {},
): Promise<PoseMediaRow> {
  await ready();
  const row: PoseMediaRow = {
    slug,
    playbackId: playbackId.trim(),
    captionsUrl,
    assetId: mux.assetId || null,
    playbackPolicy: mux.playbackPolicy || "public",
    provider,
    updatedAt: new Date().toISOString(),
  };
  memory.set(slug, row);
  invalidatePosePlaybackCache(slug);

  if (pool) {
    await pool.query(
      `INSERT INTO pose_media (slug, playback_id, provider, updated_at, captions_url, asset_id, playback_policy)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       ON CONFLICT (slug) DO UPDATE SET
         playback_id = EXCLUDED.playback_id,
         provider = EXCLUDED.provider,
         updated_at = EXCLUDED.updated_at,
         captions_url = EXCLUDED.captions_url,
         asset_id = EXCLUDED.asset_id,
         playback_policy = EXCLUDED.playback_policy`,
      [row.slug, row.playbackId, row.provider, row.updatedAt, row.captionsUrl, row.assetId, row.playbackPolicy],
    );
  } else {
    // Persist seeds in memory mode so restarts in the same workspace keep IDs.
    const path = seedPath();
    mkdirSync(dirname(path), { recursive: true });
    const existing = existsSync(path)
      ? (JSON.parse(readFileSync(path, "utf-8")) as Record<string, unknown>)
      : {};
    existing[slug] = provider || row.assetId || row.playbackPolicy === "signed"
      ? { playbackId: row.playbackId, provider, captionsUrl, assetId: row.assetId, playbackPolicy: row.playbackPolicy }
      : row.playbackId;
    writeFileSync(path, JSON.stringify(existing, null, 2));
  }

  return row;
}

export function defaultProvider(): StreamProvider {
  return streamProvider();
}
