import { sql } from "kysely";
import type { Migration } from "kysely/migration";
export const agentTeamMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE code_actions ADD COLUMN agent_name text, ADD COLUMN result_format text CHECK(result_format IN ('toon','json'))`.execute(
      db,
    );
  },
  async down(db) {
    await sql`ALTER TABLE code_actions DROP COLUMN result_format, DROP COLUMN agent_name`.execute(
      db,
    );
  },
};
