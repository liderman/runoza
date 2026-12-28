import { sql } from "kysely";
import type { Migration } from "kysely/migration";

// User uploads keep the file service's quota and lifecycle. Managed directories
// have no user owner and may be mounted only on the API, never on a worker.
export const skillAssetsMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE skill_package_files ALTER COLUMN file_id DROP NOT NULL,
 ADD COLUMN bundled bytea, ADD COLUMN bundled_hash text GENERATED ALWAYS AS (encode(sha256(bundled),'hex')) STORED,
 ADD CONSTRAINT skill_file_source CHECK ((file_id IS NULL) <> (bundled IS NULL) AND octet_length(bundled)<=10485760)`.execute(
      db,
    );
  },
  async down(db) {
    await sql`DELETE FROM skill_package_files WHERE file_id IS NULL`.execute(
      db,
    );
    await sql`ALTER TABLE skill_package_files DROP CONSTRAINT skill_file_source,DROP COLUMN bundled_hash,DROP COLUMN bundled, ALTER COLUMN file_id SET NOT NULL`.execute(
      db,
    );
  },
};
