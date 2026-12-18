/**
 * Human approvals for class videos. A class plays only when its slug AND its
 * current playback id match a complete row here — fail closed.
 *
 * Why a list in code and not a column: approval is a reviewed, attributable
 * decision (who, with what qualification, when, on what provenance). A commit
 * that adds a row is that record. It also leaves stored class rows untouched:
 * nothing in Postgres or the memory store is rewritten to "approve" a video.
 *
 * Never add a row from code, a script or a migration. A new upload gets a new
 * playback id, so it needs a new approval: an approval for an old cut never
 * carries over.
 *
 * Currently empty: no class video has been reviewed and approved.
 */

export type ClassVideoSourceKind = "filmed_instructor" | "ai_generated" | "licensed";

export type ClassVideoApproval = {
  slug: string;
  playbackId: string;
  /** Named human who reviewed the whole video. Never a tool or a model. */
  approvedBy: string;
  reviewerQualification: string;
  /** ISO date. */
  approvedOn: string;
  provenance: {
    sourceKind: ClassVideoSourceKind;
    creator: string;
    /** Performer release, licence terms, or generator terms + plan. */
    rightsNote: string;
    /** Required for ai_generated: the on-screen disclosure shown with it. */
    aiDisclosure?: string;
  };
};

export const CLASS_VIDEO_APPROVALS: readonly ClassVideoApproval[] = [];

/** Decides whether one class's current video may play. */
export type ClassVideoApprover = (slug: string, playbackId: string | null | undefined) => boolean;

function complete(a: ClassVideoApproval): boolean {
  const filled = (v: string | undefined) => !!v && v.trim().length > 0;
  return (
    filled(a.approvedBy) &&
    filled(a.reviewerQualification) &&
    /^\d{4}-\d{2}-\d{2}$/.test(a.approvedOn) &&
    filled(a.provenance.creator) &&
    filled(a.provenance.rightsNote) &&
    (a.provenance.sourceKind !== "ai_generated" ||
      (AI_CLASS_DISCLOSURE_RENDERED && filled(a.provenance.aiDisclosure)))
  );
}

/**
 * The class player (ClassDetail / ClassMuxPlayer) has no way yet to show an
 * AI-generated disclosure alongside playback; `aiDisclosure` would only be a
 * stored string. Until it does, an AI-generated class video cannot be
 * approved at all. Flip this only together with a player change and a test
 * that the disclosure renders with the video.
 */
export const AI_CLASS_DISCLOSURE_RENDERED = false;

/** Build an approver from a list. Incomplete rows approve nothing. */
export function approverFrom(approvals: readonly ClassVideoApproval[]): ClassVideoApprover {
  const ok = new Set(approvals.filter(complete).map((a) => `${a.slug}\u0000${a.playbackId.trim()}`));
  return (slug, playbackId) => {
    const id = playbackId?.trim();
    return !!id && ok.has(`${slug}\u0000${id}`);
  };
}

export const isClassVideoApproved: ClassVideoApprover = approverFrom(CLASS_VIDEO_APPROVALS);
