import { sql } from "kysely";
import type { Migration } from "kysely/migration";

// Transcription endpoints have a separate catalog from chat completions.
export const dictationMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE assistant_settings
      ADD COLUMN dictation_provider_id uuid REFERENCES provider_connections(id) ON DELETE SET NULL,
      ADD COLUMN dictation_model text`.execute(db);
  },
  async down(db) {
    await sql`ALTER TABLE assistant_settings DROP COLUMN dictation_provider_id, DROP COLUMN dictation_model`.execute(
      db,
    );
  },
};
