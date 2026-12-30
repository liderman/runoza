import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const webArtifactsMigration: Migration = {
  async up(db) {
    await sql`CREATE TABLE web_artifacts (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES organizations(id),
 owner_id uuid NOT NULL REFERENCES users(id),
 name text NOT NULL CHECK (length(name) BETWEEN 1 AND 100),
 description text NOT NULL DEFAULT '' CHECK (length(description)<=2000),
 slug text UNIQUE,
 visibility text NOT NULL DEFAULT 'private' CHECK (visibility IN ('private','organization','public')),
 revision integer NOT NULL DEFAULT 0,
 published_revision integer,
 created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(),
 published_at timestamptz
 )`.execute(db);
    await sql`CREATE INDEX web_artifacts_org ON web_artifacts (organization_id,updated_at DESC)`.execute(
      db,
    );
    await sql`CREATE TABLE web_artifact_members (
 artifact_id uuid NOT NULL REFERENCES web_artifacts ON DELETE CASCADE,
 user_id uuid NOT NULL REFERENCES users(id),
 role text NOT NULL CHECK(role IN ('viewer','editor')),
 PRIMARY KEY (artifact_id,user_id))`.execute(db);
    await sql`CREATE TABLE web_artifact_files (
 object_key text PRIMARY KEY, artifact_id uuid NOT NULL REFERENCES web_artifacts ON DELETE CASCADE,
 path text NOT NULL, size integer NOT NULL CHECK(size>=0),
 draft boolean NOT NULL DEFAULT true, live boolean NOT NULL DEFAULT false)`.execute(
      db,
    );
    for (const flag of ["draft", "live"])
      await sql`CREATE UNIQUE INDEX ${sql.id("web_artifact_" + flag)} ON web_artifact_files(artifact_id,path) WHERE ${sql.id(flag)}`.execute(
        db,
      );
  },
  async down(db) {
    await sql`DROP TABLE web_artifact_files, web_artifact_members, web_artifacts`.execute(
      db,
    );
  },
};
