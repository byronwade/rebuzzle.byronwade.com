/**
 * Creates every index the app's queries rely on (src/db/indexes.ts) in the database MONGODB_URI
 * points to. Production servers don't do this themselves, so run it once after a release. It is
 * safe to run again: an index that is already there is skipped.
 *
 * Usage: pnpm db:create-indexes
 */

import { setupDatabaseIndexes } from "../src/db/indexes";
import { closeConnection, ensureConnection } from "../src/db/mongodb";

async function main() {
  // Opening the database would otherwise start the same work in the background as well.
  process.env.REBUZZLE_SKIP_AUTO_INDEXES = "1";
  try {
    await ensureConnection();
    const { success } = await setupDatabaseIndexes();
    if (!success) process.exitCode = 1;
  } finally {
    await closeConnection();
  }
}

main().catch((error) => {
  console.error("The indexes were not created:", error);
  process.exitCode = 1;
});
