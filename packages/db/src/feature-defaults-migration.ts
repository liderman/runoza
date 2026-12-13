import { sql } from "kysely";
import type { Migration } from "kysely/migration";

// Only change the insertion default. An existing false may be an admin decision.
export const featureDefaultsMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE feature_flags ALTER COLUMN flags SET DEFAULT '{"chat":true,"code":true,"skills":true,"mcp":true,"schedules":true}'::jsonb`.execute(
      db,
    );
  },
  async down(db) {
    await sql`ALTER TABLE feature_flags ALTER COLUMN flags SET DEFAULT '{"chat":true,"code":false,"skills":false,"mcp":false,"schedules":false}'::jsonb`.execute(
      db,
    );
  },
};
