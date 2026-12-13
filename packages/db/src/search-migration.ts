import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const searchMigration: Migration = {
  async up(db) {
    await sql`CREATE TABLE search_providers(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
 kind text NOT NULL, name text NOT NULL,
 secret_ciphertext text NOT NULL, enabled boolean NOT NULL,
 preferred boolean NOT NULL DEFAULT false,
 created_at timestamptz NOT NULL DEFAULT now(),
 CHECK (NOT preferred OR enabled), UNIQUE(organization_id,name))`.execute(db);
    await sql`CREATE UNIQUE INDEX search_preferred ON search_providers(organization_id) WHERE preferred`.execute(
      db,
    );
  },
  async down(db) {
    await sql`DROP TABLE search_providers`.execute(db);
  },
};
