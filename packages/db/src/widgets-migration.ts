import { sql } from "kysely";
import type { Migration } from "kysely/migration";
export const widgetsMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE messages ADD COLUMN widget_refs jsonb NOT NULL DEFAULT '[]';
 ALTER TABLE chat_runs ADD COLUMN widget_mode text NOT NULL DEFAULT 'auto' CHECK(widget_mode IN ('auto','text','requested'));
 CREATE TABLE inline_widgets (
 key text PRIMARY KEY, family text NOT NULL, version integer NOT NULL CHECK(version>0),
 message_id uuid NOT NULL REFERENCES messages ON DELETE CASCADE,
 parent text REFERENCES inline_widgets(key) ON DELETE SET NULL,
 call_id text NOT NULL, definition jsonb NOT NULL, meta jsonb NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now(),
 UNIQUE(message_id,call_id), UNIQUE(message_id,family)
 );
 CREATE INDEX widget_family ON inline_widgets(family,version);
 CREATE TABLE widget_comments(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), widget text NOT NULL REFERENCES inline_widgets(key) ON DELETE CASCADE,
 author uuid NOT NULL REFERENCES users(id), parent uuid REFERENCES widget_comments(id) ON DELETE CASCADE,
 body text NOT NULL, selection jsonb NOT NULL, resolved boolean NOT NULL DEFAULT false, created_at timestamptz NOT NULL DEFAULT now());
 CREATE INDEX widget_threads ON widget_comments(widget,created_at);
 CREATE TABLE widget_states(widget text NOT NULL REFERENCES inline_widgets(key) ON DELETE CASCADE,
 account uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE, state jsonb NOT NULL,PRIMARY KEY(widget,account))`.execute(
      db,
    );
  },
  async down(db) {
    await sql`DROP TABLE widget_comments,widget_states,inline_widgets;ALTER TABLE chat_runs DROP COLUMN widget_mode;ALTER TABLE messages DROP COLUMN widget_refs`.execute(
      db,
    );
  },
};
