import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const imageToolsMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE assistant_settings
      ADD COLUMN generation_provider_id uuid,
      ADD COLUMN generation_model text,
      ADD COLUMN edit_provider_id uuid,
      ADD COLUMN edit_model text,
      ADD FOREIGN KEY (generation_provider_id,generation_model) REFERENCES provider_models(provider_id,id) MATCH FULL ON DELETE SET NULL,
      ADD FOREIGN KEY (edit_provider_id,edit_model) REFERENCES provider_models(provider_id,id) MATCH FULL ON DELETE SET NULL`.execute(
      db,
    );
  },
  async down(db) {
    await sql`ALTER TABLE assistant_settings
      DROP COLUMN generation_provider_id, DROP COLUMN generation_model,
      DROP COLUMN edit_provider_id, DROP COLUMN edit_model`.execute(db);
  },
};
