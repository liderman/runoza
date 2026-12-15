import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const reviewerMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE permission_settings
 DROP CONSTRAINT permission_settings_output_tokens_check,
 ALTER COLUMN output_tokens SET DEFAULT 16000,
 ADD CONSTRAINT permission_settings_output_tokens_check CHECK(output_tokens >= 256),
 ADD COLUMN reasoning text,
 ADD COLUMN secondary_reasoning text`.execute(db);
  },
  async down(db) {
    await sql`UPDATE permission_settings SET output_tokens=8192 WHERE output_tokens>8192`.execute(
      db,
    );
    await sql`ALTER TABLE permission_settings
 DROP COLUMN reasoning,DROP COLUMN secondary_reasoning,
 DROP CONSTRAINT permission_settings_output_tokens_check,
 ALTER COLUMN output_tokens SET DEFAULT 1024,
 ADD CONSTRAINT permission_settings_output_tokens_check CHECK(output_tokens BETWEEN 256 AND 8192)`.execute(
      db,
    );
  },
};
