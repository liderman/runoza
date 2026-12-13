import type { Migration } from "kysely/migration";
import { sql } from "kysely";

export const browserSettingsMigration: Migration = {
  async up(db) {
    await sql`
      CREATE TABLE browser_settings (
        id integer PRIMARY KEY DEFAULT 1 CHECK (id = 1),
        captcha_bypass_enabled boolean NOT NULL DEFAULT false,
        updated_at timestamptz NOT NULL DEFAULT now()
      )
    `.execute(db);

    await sql`
      INSERT INTO browser_settings DEFAULT VALUES
    `.execute(db);
  },
  async down(db) {
    await sql`DROP TABLE browser_settings`.execute(db);
  },
};
