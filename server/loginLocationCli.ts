import { Pool } from "pg";
import {
  LOGIN_EVENTS_SINCE_SQL,
  LOGIN_REPORT_WINDOWS,
  formatLoginLocationReport,
  loginEventFromDbRow,
  loginReportSince,
  summarizeLoginEvents,
  type LoginEventRow,
} from "./loginLocations";
import { safeErrorText } from "./startup";

/**
 * Print the 7- and 30-day sign-in place report. Exit code 0 on success.
 * The query is the fixed column list in `LOGIN_EVENTS_SINCE_SQL` — email and
 * the network address are not selected.
 */
export async function runLoginLocationReport(
  env: NodeJS.ProcessEnv = process.env,
  out: { log: (line: string) => void; error: (line: string) => void } = console,
): Promise<number> {
  const url = env.DATABASE_URL?.trim();
  if (!url) {
    out.error("DATABASE_URL is not set. Point it at the production database and run again.");
    return 1;
  }
  const now = new Date();
  const since = loginReportSince(now, LOGIN_REPORT_WINDOWS[LOGIN_REPORT_WINDOWS.length - 1]!);
  const pool = new Pool({ connectionString: url, ssl: { rejectUnauthorized: false } });
  try {
    const result = await pool.query(LOGIN_EVENTS_SINCE_SQL, [since]);
    const events = result.rows.map((row) => loginEventFromDbRow(row as LoginEventRow & {
      user_id: number;
      created_at: string;
      kind: string;
      country: string | null;
      region: string | null;
      city: string | null;
    }));
    out.log(formatLoginLocationReport(summarizeLoginEvents(events, now)).replace(/\n$/, ""));
    return 0;
  } catch (error) {
    const code = (error as { code?: string }).code;
    if (code === "42P01") {
      out.error(
        "login_events does not exist yet. Deploy this change (the server applies drizzle/schema.sql on boot) or run that file against the database, then try again.",
      );
    } else {
      out.error(safeErrorText(error));
    }
    return 1;
  } finally {
    await pool.end();
  }
}
