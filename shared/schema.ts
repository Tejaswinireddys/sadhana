import type { BillingEntitlement, PendingConsent, PurchaseRecord, ConsentAuditEntry, AccountCancellation } from "./billing";
import { passwordSchema, credentialsSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, verifyEmailSchema, resendVerificationSchema, MIN_HOLD_SECONDS, MAX_HOLD_SECONDS, posePlanSchema, clampHoldSeconds } from "./validation";
export { passwordSchema, credentialsSchema, loginSchema, forgotPasswordSchema, resetPasswordSchema, verifyEmailSchema, resendVerificationSchema, MIN_HOLD_SECONDS, MAX_HOLD_SECONDS, posePlanSchema, clampHoldSeconds } from "./validation";
export type { Credentials, LoginCredentials, PosePlan } from "./validation";
import { pgTable, text, integer, serial, boolean, uniqueIndex, jsonb, index } from "drizzle-orm/pg-core";
import { createInsertSchema } from "drizzle-zod";
import { CLASS_LEVELS, CLASS_PLAYBACK_POLICIES, CLASS_TIERS, type ClassChapter } from "./classLibrary";
import { z } from "zod";

// Optional accounts. Practice data stays keyed by ownerId — an anonymous device
// id for guests, or `user:<id>` once someone signs in — so guest mode keeps
// working exactly as before and signing in simply changes which owner is active.
export const users = pgTable(
  "users",
  {
    id: serial("id").primaryKey(),
    email: text("email").notNull(),
    passwordHash: text("password_hash").notNull(),
    displayName: text("display_name"),
    /** False until the user completes email verification after signup. */
    emailVerified: boolean("email_verified").notNull().default(false),
    plan: text("plan", { enum: ["free", "plus"] }).notNull().default("free"),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("users_email_idx").on(t.email)],
);

export type User = typeof users.$inferSelect;
/** Never leaves the server with the hash attached. */
export type PublicUser = Pick<User, "id" | "email" | "displayName" | "emailVerified" | "createdAt" | "plan">;

export const authSessions = pgTable(
  "auth_sessions",
  {
    id: serial("id").primaryKey(),
    token: text("token").notNull(),
    userId: integer("user_id").notNull(),
    createdAt: text("created_at").notNull(),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [uniqueIndex("auth_sessions_token_idx").on(t.token)],
);

export type AuthSession = typeof authSessions.$inferSelect;

/**
 * One row per successful sign-in. Country, region and city are a coarse place
 * derived on the server. The network address is deliberately not a column.
 */
export const loginEvents = pgTable(
  "login_events",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    createdAt: text("created_at").notNull(),
    kind: text("kind", { enum: ["login", "signup", "verify", "reset"] }).notNull(),
    country: text("country"),
    region: text("region"),
    city: text("city"),
  },
  (t) => [
    index("login_events_created_at_idx").on(t.createdAt),
    index("login_events_user_idx").on(t.userId),
  ],
);

export type LoginEvent = typeof loginEvents.$inferSelect;
export type LoginKind = LoginEvent["kind"];
/** What a sign-in records. No network address. */
export type NewLoginEvent = {
  userId: number;
  createdAt: string;
  kind: LoginKind;
  country: string | null;
  region: string | null;
  city: string | null;
};

export const deleteAccountSchema = z.object({
  password: z.string().min(1, "Enter your password to confirm"),
});

/** One-time password reset tokens (hashed at rest). */
export const passwordResetTokens = pgTable(
  "password_reset_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("password_reset_tokens_hash_idx").on(t.tokenHash)],
);

export type PasswordResetToken = typeof passwordResetTokens.$inferSelect;

/** One-time email verification tokens (hashed at rest). */
export const emailVerificationTokens = pgTable(
  "email_verification_tokens",
  {
    id: serial("id").primaryKey(),
    userId: integer("user_id").notNull(),
    tokenHash: text("token_hash").notNull(),
    expiresAt: text("expires_at").notNull(),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("email_verification_tokens_hash_idx").on(t.tokenHash)],
);

export type EmailVerificationToken = typeof emailVerificationTokens.$inferSelect;

// Practice sessions logged after completing a timed practice
export const sessions = pgTable("sessions", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  date: text("date").notNull(), // ISO date string (YYYY-MM-DD or full ISO)
  /**
   * Minutes ACTUALLY practiced (wall-clock elapsed). This is the single
   * definition of a session's duration — stats, the journal and the completion
   * screen all read it. What the user *planned* lives in `plannedMinutes` and
   * is never mixed into totals.
   */
  durationMinutes: integer("duration_minutes").notNull(),
  /** Minutes the session was designed to take. Nullable for legacy rows. */
  plannedMinutes: integer("planned_minutes"),
  /** Poses held to completion, and poses skipped past. Nullable for legacy rows. */
  posesCompleted: integer("poses_completed"),
  posesSkipped: integer("poses_skipped"),
  asanas: text("asanas").notNull().default("[]"), // JSON array of asana slugs/names
  pathwaySlug: text("pathway_slug"),
  notes: text("notes"),
  kind: text("kind").notNull().default("asana"), // 'asana' | 'breathing' | 'meditation'
  preMood: text("pre_mood"), // mood chip recorded before practice
  postMood: text("post_mood"), // mood chip recorded after practice
  /** Rate of perceived exertion 1–10. Nullable for legacy rows. */
  rpe: integer("rpe"),
});

export const insertSessionSchema = createInsertSchema(sessions).omit({ id: true, ownerId: true });
export type InsertSession = z.infer<typeof insertSessionSchema>;
export type Session = typeof sessions.$inferSelect;

// User preferences (one row per owner)
export const preferences = pgTable("preferences", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  motionEnabled: integer("motion_enabled").notNull().default(1), // 1 = animations on
  voiceEnabled: integer("voice_enabled").notNull().default(1), // 1 = voice narration on
  /** Allow browser speechSynthesis when no MP3 narration is available. */
  allowRobotVoice: integer("allow_robot_voice").notNull().default(0),
});

export const insertPreferencesSchema = createInsertSchema(preferences).omit({ id: true, ownerId: true });
export type InsertPreferences = z.infer<typeof insertPreferencesSchema>;
export type Preferences = typeof preferences.$inferSelect;

// Pathway enrollments
export const pathwayEnrollments = pgTable("pathway_enrollments", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  pathwaySlug: text("pathway_slug").notNull(),
  startDate: text("start_date").notNull(),
  active: integer("active").notNull().default(1),
});

export const insertEnrollmentSchema = createInsertSchema(pathwayEnrollments).omit({
  id: true,
  ownerId: true,
});
export type InsertEnrollment = z.infer<typeof insertEnrollmentSchema>;
export type Enrollment = typeof pathwayEnrollments.$inferSelect;

// Favorite affirmations
export const favoriteAffirmations = pgTable("favorite_affirmations", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  affirmationText: text("affirmation_text").notNull(),
  createdAt: text("created_at").notNull(),
});

export const insertFavoriteSchema = createInsertSchema(favoriteAffirmations).omit({
  id: true,
  ownerId: true,
});
export type InsertFavorite = z.infer<typeof insertFavoriteSchema>;
export type Favorite = typeof favoriteAffirmations.$inferSelect;

// Journal entries
export const journalEntries = pgTable("journal_entries", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  date: text("date").notNull(),
  title: text("title"),
  body: text("body").notNull().default(""),
  mood: text("mood"),
  tags: text("tags").notNull().default("[]"), // JSON array
});

export const insertJournalSchema = createInsertSchema(journalEntries).omit({ id: true, ownerId: true });
export type InsertJournal = z.infer<typeof insertJournalSchema>;
export type Journal = typeof journalEntries.$inferSelect;

// Active personalization profile (single active row per owner, history retained)
export const userProfiles = pgTable("user_profiles", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  profileId: text("profile_id").notNull(), // FK to static profile id
  activatedAt: text("activated_at").notNull(),
  active: boolean("active").notNull().default(true),
});

export const insertUserProfileSchema = createInsertSchema(userProfiles).omit({
  id: true,
  ownerId: true,
});
export type InsertUserProfile = z.infer<typeof insertUserProfileSchema>;
export type UserProfile = typeof userProfiles.$inferSelect;

// Billing entitlements — one row per owner (device/account). Durable in Postgres
// so a Stripe subscription's access survives Render's ephemeral filesystem.
export const entitlements = pgTable(
  "entitlements",
  {
    id: serial("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    plan: text("plan").notNull().default("free"),
    status: text("status").notNull().default("active"),
    renewsAt: text("renews_at"),
    stripeCustomerId: text("stripe_customer_id"),
    stripeSubscriptionId: text("stripe_subscription_id"),
    billingDetails: jsonb("billing_details").$type<BillingEntitlement>(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => ({
    ownerUnique: uniqueIndex("entitlements_owner_id_unique").on(t.ownerId),
    customerUnique: uniqueIndex("entitlements_stripe_customer_id_unique").on(t.stripeCustomerId),
    subscriptionUnique: uniqueIndex("entitlements_stripe_subscription_id_unique").on(t.stripeSubscriptionId),
  }),
);
export type Entitlement = typeof entitlements.$inferSelect;

// Kids stickers earned by completing a kids pose
export const kidsStickers = pgTable("kids_stickers", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  poseSlug: text("pose_slug").notNull(),
  earnedAt: text("earned_at").notNull(),
});

export const insertStickerSchema = createInsertSchema(kidsStickers).omit({ id: true, ownerId: true });
export type InsertSticker = z.infer<typeof insertStickerSchema>;
export type Sticker = typeof kidsStickers.$inferSelect;

// Favorited library poses (v3.4)
export const favoriteAsanas = pgTable("favorite_asanas", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  slug: text("slug").notNull(),
  createdAt: text("created_at").notNull(),
});

export const insertFavoriteAsanaSchema = createInsertSchema(favoriteAsanas).omit({
  id: true,
  ownerId: true,
});
export type InsertFavoriteAsana = z.infer<typeof insertFavoriteAsanaSchema>;
export type FavoriteAsana = typeof favoriteAsanas.$inferSelect;

// Celebrated milestones — recorded once so each is celebrated only a single time (v3.4)
export const milestones = pgTable("milestones", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  kind: text("kind").notNull(), // 'streak_7', 'total_50', etc.
  reachedAt: text("reached_at").notNull(),
});

export const insertMilestoneSchema = createInsertSchema(milestones).omit({ id: true, ownerId: true });
export type InsertMilestone = z.infer<typeof insertMilestoneSchema>;
export type Milestone = typeof milestones.$inferSelect;

/**
 * Global per-pose adaptive stream playback IDs (Bunny / Mux / Cloudflare).
 * Not owner-scoped — catalog media, not user data.
 */
export const poseMedia = pgTable(
  "pose_media",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    playbackId: text("playback_id").notNull(),
    assetId: text("asset_id"),
    playbackPolicy: text("playback_policy").notNull().default("public"),
    captionsUrl: text("captions_url"),
    /** Optional per-row override; otherwise STREAM_PROVIDER env applies. */
    provider: text("provider"),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("pose_media_slug_idx").on(t.slug)],
);

export const insertPoseMediaSchema = createInsertSchema(poseMedia).omit({ id: true });
export type InsertPoseMedia = z.infer<typeof insertPoseMediaSchema>;
export type PoseMedia = typeof poseMedia.$inferSelect;

// Personal notes per pose (v3.4) — one row per (owner, slug)
export const poseNotes = pgTable(
  "pose_notes",
  {
    id: serial("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    slug: text("slug").notNull(),
    body: text("body").notNull(),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("pose_notes_owner_slug_idx").on(t.ownerId, t.slug)],
);

export const insertPoseNoteSchema = createInsertSchema(poseNotes).omit({ id: true, ownerId: true });
export type InsertPoseNote = z.infer<typeof insertPoseNoteSchema>;
export type PoseNote = typeof poseNotes.$inferSelect;

// Mobility check-ins for the 60-day splits program (v3.5)
export const mobilityCheckIns = pgTable("mobility_check_ins", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  pathwaySlug: text("pathway_slug").notNull(),
  day: integer("day").notNull(), // 1..60
  frontSplitInches: integer("front_split_inches").notNull(), // gap between hip and floor in the front split (inches)
  backSplitInches: integer("back_split_inches"), // nullable — only if trying backbends
  notes: text("notes"),
  createdAt: text("created_at").notNull(),
});

export const insertMobilityCheckInSchema = createInsertSchema(mobilityCheckIns).omit({
  id: true,
  ownerId: true,
});
export type InsertMobilityCheckIn = z.infer<typeof insertMobilityCheckInSchema>;
export type MobilityCheckIn = typeof mobilityCheckIns.$inferSelect;

// Custom sequences built with the Sequence Builder (v5.1)
export const customFlows = pgTable("custom_flows", {
  id: serial("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  name: text("name").notNull(),
  description: text("description"),
  poseSequence: text("pose_sequence").notNull().default("[]"), // JSON array of { slug, holdSeconds, sides? }
  createdAt: text("created_at").notNull(),
  lastUsedAt: text("last_used_at"),
});

/**
 * Hold-duration bounds, shared by the client input and the server.
 *
 * Under 5s nothing has time to happen; over 300s is not a hold, it's a nap with
 * a timer. The server previously accepted anything a number could hold, so a
 * mangled input persisted a 33-minute Mountain Pose end to end.
 */
export const insertCustomFlowSchema = createInsertSchema(customFlows)
  .omit({ id: true, ownerId: true })
  .extend({
    name: z.string().min(1, "Name is required").max(80, "Keep the name under 80 characters"),
    // Validated as JSON *content*, not just as a string — the column stores
    // text, but what goes in it drives a timer a person follows with their body.
    poseSequence: z
      .string()
      .superRefine((raw, ctx) => {
        let parsed: unknown;
        try {
          parsed = JSON.parse(raw);
        } catch {
          ctx.addIssue({ code: z.ZodIssueCode.custom, message: "Pose sequence must be valid JSON" });
          return;
        }
        const result = z.array(posePlanSchema).min(1, "Add at least one pose").safeParse(parsed);
        if (!result.success) {
          for (const issue of result.error.issues) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: `Pose ${issue.path[0] !== undefined ? Number(issue.path[0]) + 1 : "?"}: ${issue.message}`,
            });
          }
        }
      }),
  });
export type InsertCustomFlow = z.infer<typeof insertCustomFlowSchema>;
export type CustomFlow = typeof customFlows.$inferSelect;


// JSONB preserves the exact captured billing payload, including monetary units and terms.
export const billingPendingConsent = pgTable("billing_pending_consent", {
  ownerId: text("owner_id").primaryKey(),
  record: jsonb("record").$type<PendingConsent>().notNull(),
});
export const billingPurchases = pgTable("billing_purchases", {
  sequence: serial("sequence").notNull(),
  id: text("id").primaryKey(),
  ownerId: text("owner_id").notNull(),
  chargedAt: text("charged_at").notNull(),
  record: jsonb("record").$type<PurchaseRecord>().notNull(),
}, (t) => [index("billing_purchases_owner_idx").on(t.ownerId)]);
export const billingConsentAudit = pgTable("billing_consent_audit", {
  id: text("id").primaryKey(),
  sequence: serial("sequence").notNull(),
  ownerId: text("owner_id"),
  kind: text("kind", { enum: ["consent", "account_cancellation"] }).notNull(),
  record: jsonb("record").$type<ConsentAuditEntry | AccountCancellation>().notNull(),
}, (t) => [index("billing_consent_audit_owner_idx").on(t.ownerId)]);
export const billingPaywallSnapshots = pgTable("billing_paywall_snapshots", {
  id: text("id").primaryKey(),
  html: text("html").notNull(),
});


export const stripeEvents = pgTable("stripe_events", {
  id: text("id").primaryKey(),
  type: text("type").notNull(),
  processedAt: text("processed_at").notNull(),
});
export type StripeEventRecord = typeof stripeEvents.$inferSelect;

// Guided video classes (Mux). The library catalogue is data, not code, so new
// classes ship without a deploy; `published` keeps drafts off the API.
export const classes = pgTable(
  "classes",
  {
    id: serial("id").primaryKey(),
    slug: text("slug").notNull(),
    title: text("title").notNull(),
    description: text("description").notNull().default(""),
    instructorName: text("instructor_name").notNull(),
    level: text("level", { enum: CLASS_LEVELS }).notNull(),
    durationMinutes: integer("duration_minutes").notNull(),
    focusTags: jsonb("focus_tags").$type<string[]>().notNull().default([]),
    muxPlaybackId: text("mux_playback_id"),
    thumbnailUrl: text("thumbnail_url"),
    tier: text("tier", { enum: CLASS_TIERS }).notNull().default("free"),
    // "signed": the playback id streams only with a server-minted JWT. Plus
    // classes must be signed; a public id is enough on its own to stream.
    playbackPolicy: text("playback_policy", { enum: CLASS_PLAYBACK_POLICIES }).notNull().default("public"),
    // [{ startSec, title, poseSlug? }] — see docs/classes.md. Empty for most rows.
    chapters: jsonb("chapters").$type<ClassChapter[]>().notNull().default([]),
    thumbnailTimeSec: integer("thumbnail_time_sec"),
    published: boolean("published").notNull().default(false),
    createdAt: text("created_at").notNull(),
  },
  (t) => [uniqueIndex("classes_slug_idx").on(t.slug)],
);
export type ClassRow = typeof classes.$inferSelect;
export type InsertClass = Omit<typeof classes.$inferInsert, "id">;

// Watch progress per owner (guest device id or `user:<id>`), one row per class.
export const classProgress = pgTable(
  "class_progress",
  {
    id: serial("id").primaryKey(),
    ownerId: text("owner_id").notNull(),
    classId: integer("class_id").notNull().references(() => classes.id, { onDelete: "cascade" }),
    secondsWatched: integer("seconds_watched").notNull().default(0),
    completed: boolean("completed").notNull().default(false),
    updatedAt: text("updated_at").notNull(),
  },
  (t) => [uniqueIndex("class_progress_owner_class_idx").on(t.ownerId, t.classId)],
);
export type ClassProgressRow = typeof classProgress.$inferSelect;
