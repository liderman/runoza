import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const arbiterBudgetMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE permission_settings
      DROP CONSTRAINT permission_settings_max_calls_check,
      ALTER COLUMN max_calls TYPE bigint,
      ALTER COLUMN max_calls SET DEFAULT 0,
      ADD CONSTRAINT permission_settings_max_calls_check CHECK(max_calls >= 0)`.execute(
      db,
    );
  },
  async down(db) {
    await sql`UPDATE permission_settings SET max_calls=20 WHERE max_calls=0`.execute(
      db,
    );
    await sql`ALTER TABLE permission_settings
      DROP CONSTRAINT permission_settings_max_calls_check,
      ADD CONSTRAINT permission_settings_max_calls_check CHECK(max_calls BETWEEN 1 AND 100),
      ALTER COLUMN max_calls TYPE integer,
      ALTER COLUMN max_calls SET DEFAULT 20`.execute(db);
  },
};
