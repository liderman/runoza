import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const skillLibraryMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE skills
 ALTER COLUMN owner_id DROP NOT NULL,
 ADD COLUMN managed_key text,
 ADD COLUMN is_set boolean NOT NULL DEFAULT false,
 ADD COLUMN category text NOT NULL DEFAULT 'General',
 ADD COLUMN author text,
 ADD COLUMN active boolean NOT NULL DEFAULT true,
 ADD COLUMN default_enabled boolean,
 ADD COLUMN default_pinned boolean NOT NULL DEFAULT false,
 ADD CONSTRAINT skill_origin CHECK ((owner_id IS NULL) = (managed_key IS NOT NULL) AND (managed_key IS NULL OR visibility='organization')),
 ADD CONSTRAINT skill_defaults CHECK (NOT default_pinned OR default_enabled IS TRUE),
 ADD UNIQUE (organization_id,managed_key)`.execute(db);
    await sql`CREATE TABLE skill_members (
 set_id uuid REFERENCES skills(id) ON DELETE CASCADE,
 skill_id uuid REFERENCES skills(id) ON DELETE CASCADE,
 PRIMARY KEY(set_id,skill_id), CHECK(set_id<>skill_id))`.execute(db);
    await sql`CREATE INDEX skill_members_reverse ON skill_members(skill_id)`.execute(
      db,
    );
    await sql`CREATE TABLE skill_likes (
 skill_id uuid REFERENCES skills(id) ON DELETE CASCADE,
 user_id uuid REFERENCES users(id) ON DELETE CASCADE,
 PRIMARY KEY(skill_id,user_id))`.execute(db);
    await sql`CREATE INDEX skill_library ON skills(organization_id,visibility,active)`.execute(
      db,
    );
  },
  async down(db) {
    await sql`DROP TABLE skill_likes,skill_members`.execute(db);
    await sql`DELETE FROM skills WHERE managed_key IS NOT NULL OR is_set`.execute(
      db,
    );
    await sql`ALTER TABLE skills DROP COLUMN managed_key,DROP COLUMN is_set,DROP COLUMN category,DROP COLUMN author,DROP COLUMN active,DROP COLUMN default_enabled,DROP COLUMN default_pinned,ALTER COLUMN owner_id SET NOT NULL`.execute(
      db,
    );
  },
};
