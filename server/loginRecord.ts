import type { LoginKind } from "@shared/schema";
import { resolveClientIp } from "./clientAddress";
import { lookupCoarsePlace } from "./loginGeo";
import { blankPlace, coarsePlace, toNewLoginEvent, type CoarsePlace } from "./loginLocations";
import { safeErrorText } from "./startup";
import { storage } from "./storage";

/** Enough of an Express request to read the client address. */
export type SignInRequest = {
  get(name: string): string | undefined;
  socket?: { remoteAddress?: string | null };
};

export type SignInRecordDeps = {
  insert?: (event: ReturnType<typeof toNewLoginEvent>) => Promise<void>;
  lookup?: (ip: string) => CoarsePlace | null;
  now?: () => Date;
  behindRender?: boolean;
};

let warnedMissingRenderIp = false;

/**
 * Record a coarse place after a session has already been created.
 * Lookup and insert failures are swallowed: the sign-in response is unchanged
 * either way. The network address is used in memory and then discarded.
 */
export async function recordSignInFromRequest(
  req: SignInRequest,
  userId: number,
  kind: LoginKind,
  deps: SignInRecordDeps = {},
): Promise<void> {
  const behindRender = deps.behindRender ?? process.env.RENDER === "true";
  let place = blankPlace();
  try {
    const ip = resolveClientIp({
      behindRender,
      cfConnectingIp: req.get("cf-connecting-ip"),
      socketAddress: req.socket?.remoteAddress ?? null,
    });
    if (behindRender && !ip && !warnedMissingRenderIp) {
      warnedMissingRenderIp = true;
      console.warn(
        "[login-geo] a sign-in on Render had no usable CF-Connecting-IP; the place was left blank. X-Forwarded-For is not used.",
      );
    }
    if (ip) {
      const found = (deps.lookup ?? lookupCoarsePlace)(ip);
      if (found) place = coarsePlace(found);
    }
  } catch {
    place = blankPlace();
  }

  try {
    const event = toNewLoginEvent(userId, kind, place, (deps.now ?? (() => new Date()))().toISOString());
    await (deps.insert ?? ((row) => storage.insertLoginEvent(row)))(event);
  } catch (error) {
    console.error(
      `[auth] sign-in place was not recorded for user ${userId} (${kind}): ${safeErrorText(error)}`,
    );
  }
}
