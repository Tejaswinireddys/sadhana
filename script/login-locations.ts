import "dotenv/config";
import { runLoginLocationReport } from "../server/loginLocationCli";

/**
 *   DATABASE_URL=postgres://... npm run report:login-locations
 *
 * Prints sign-in counts by country and by city for the last 7 and 30 days.
 * No emails and no network addresses.
 */
const code = await runLoginLocationReport();
if (code) process.exitCode = code;
