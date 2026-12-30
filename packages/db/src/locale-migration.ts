import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const localeMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE users DROP CONSTRAINT users_locale_check,
      ADD CONSTRAINT users_locale_check CHECK (locale IN ('en','ru','es','pt-br','zh-cn','ja','ar'))`.execute(
      db,
    );
  },
  async down(db) {
    await sql`UPDATE users SET locale='en' WHERE locale NOT IN ('en','ru')`.execute(
      db,
    );
    await sql`ALTER TABLE users DROP CONSTRAINT users_locale_check,
      ADD CONSTRAINT users_locale_check CHECK (locale IN ('en','ru'))`.execute(
      db,
    );
  },
};
