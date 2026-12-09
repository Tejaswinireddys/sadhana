/**
 * Practitioner-facing mail failure. Server logs and the boot warning keep the
 * operator detail (EMAIL_FROM, SMTP, Resend). These sentences do not.
 */
export const MAIL_COULD_NOT_SEND =
  "We couldn't send the email right now. Please try again shortly or contact support.";

/**
 * Known before any send: the configured transport will not deliver (missing
 * EMAIL_FROM, or a Resend sandbox address). Retrying does not help, so this
 * must not ask the practitioner to try again shortly.
 */
export const MAIL_NOT_DELIVERABLE =
  "This server can't send email right now. Contact support — trying again will not deliver a message.";
