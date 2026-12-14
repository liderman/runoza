import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const visionMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE assistant_settings
      ADD COLUMN vision_provider_id uuid,
      ADD COLUMN vision_model text,
      ADD FOREIGN KEY (vision_provider_id,vision_model) REFERENCES provider_models(provider_id,id) MATCH FULL ON DELETE SET NULL`.execute(
      db,
    );
  },
  async down(db) {
    await sql`ALTER TABLE assistant_settings DROP COLUMN vision_provider_id, DROP COLUMN vision_model`.execute(
      db,
    );
  },
};
