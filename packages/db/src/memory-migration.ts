import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const memoryMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE chat_runs ADD COLUMN memory_mode text NOT NULL DEFAULT 'off' CHECK(memory_mode IN ('off','read','write'));
ALTER TABLE messages ADD COLUMN memory_mode text NOT NULL DEFAULT 'off' CHECK(memory_mode IN ('off','read','write'));
CREATE TABLE memory_settings(
 organization_id uuid PRIMARY KEY REFERENCES organizations ON DELETE CASCADE,
 config jsonb NOT NULL DEFAULT '{}', revision integer NOT NULL DEFAULT 1,
 generation uuid NOT NULL DEFAULT gen_random_uuid(), dimensions integer, ready boolean NOT NULL DEFAULT false,
 maintenance_until timestamptz, fault text, next_retry timestamptz, run_until timestamptz
);
CREATE TABLE memory_spaces(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
 user_id uuid REFERENCES users ON DELETE CASCADE, project_id uuid REFERENCES projects ON DELETE CASCADE,
 personal_preferences boolean NOT NULL DEFAULT false, enabled boolean NOT NULL DEFAULT true, collect boolean NOT NULL DEFAULT false,
 epoch bigint NOT NULL DEFAULT 0, summary jsonb NOT NULL DEFAULT '[]',
 CHECK(num_nonnulls(user_id,project_id)=1),
 UNIQUE NULLS NOT DISTINCT(organization_id,user_id,project_id)
);
CREATE TABLE memory_items(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), space_id uuid NOT NULL REFERENCES memory_spaces ON DELETE CASCADE,
 author_id uuid NOT NULL REFERENCES users, text text NOT NULL CHECK(length(text) BETWEEN 1 AND 4000),
 kind text NOT NULL, topic text NOT NULL DEFAULT '', pinned boolean NOT NULL DEFAULT false,
 status text NOT NULL CHECK(status IN ('active','review','superseded')),
 operation text NOT NULL DEFAULT 'ADD', target_id uuid REFERENCES memory_items ON DELETE SET NULL, target_version integer,
 version integer NOT NULL DEFAULT 1, source_type text NOT NULL, message_id uuid REFERENCES messages ON DELETE CASCADE,
 evidence_id uuid REFERENCES messages ON DELETE CASCADE,
 event_at timestamptz, confirmed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now(),
 updated_at timestamptz NOT NULL DEFAULT now(), fingerprint text NOT NULL,
 UNIQUE(space_id,fingerprint)
);
CREATE INDEX memory_scope ON memory_items(space_id,status,updated_at DESC);
CREATE FUNCTION memory_document(text) RETURNS tsvector LANGUAGE SQL IMMUTABLE PARALLEL SAFE AS $$
 SELECT to_tsvector('simple',left($1,50000)) || to_tsvector('english',left($1,50000)) || to_tsvector('russian',left($1,50000))
$$;
CREATE INDEX memory_search ON memory_items USING gin(memory_document(text || ' ' || topic));
CREATE INDEX memory_run_user ON chat_runs(user_message_id);
CREATE INDEX memory_run_chat ON chat_runs(conversation_id,created_at);
CREATE INDEX memory_chat_search ON messages USING gin(memory_document(content)) WHERE memory_mode <> 'off';
CREATE TABLE memory_versions(
 item_id uuid NOT NULL REFERENCES memory_items ON DELETE CASCADE, version integer NOT NULL,
 snapshot jsonb NOT NULL, PRIMARY KEY(item_id,version)
);
CREATE TABLE memory_exclusions(
 space_id uuid NOT NULL REFERENCES memory_spaces ON DELETE CASCADE, fingerprint text NOT NULL,
 PRIMARY KEY(space_id,fingerprint)
);
CREATE TABLE memory_excluded_sources(
 space_id uuid NOT NULL REFERENCES memory_spaces ON DELETE CASCADE,
 message_id uuid NOT NULL REFERENCES messages ON DELETE CASCADE,
 PRIMARY KEY(space_id,message_id)
);
CREATE TABLE memory_calls(
 run_id uuid NOT NULL REFERENCES chat_runs ON DELETE CASCADE, call_id text NOT NULL,
 item_id uuid REFERENCES memory_items ON DELETE SET NULL, action text NOT NULL, version integer,
 PRIMARY KEY(run_id,call_id)
);
CREATE TABLE memory_jobs(
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), space_id uuid NOT NULL REFERENCES memory_spaces ON DELETE CASCADE,
 run_id uuid NOT NULL UNIQUE REFERENCES chat_runs ON DELETE CASCADE, epoch bigint NOT NULL,
 heavy boolean NOT NULL DEFAULT false, due_at timestamptz NOT NULL, attempts integer NOT NULL DEFAULT 0,
 lease uuid, expires timestamptz, fault text, batch_id text, batch_revision integer, input_hash text
);
CREATE INDEX memory_queue ON memory_jobs(due_at);
CREATE TABLE memory_metrics(
 organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
 day date NOT NULL, operation text NOT NULL, requests bigint NOT NULL, failed bigint NOT NULL,
 elapsed_ms bigint NOT NULL, input_tokens bigint NOT NULL, output_tokens bigint NOT NULL,
 cached_tokens bigint NOT NULL, estimated bigint NOT NULL, PRIMARY KEY(organization_id,day,operation)
);
CREATE TABLE memory_usage(
 organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE, day date NOT NULL,
 user_id uuid NOT NULL REFERENCES users, requests integer NOT NULL, tokens bigint NOT NULL DEFAULT 0,
 PRIMARY KEY(organization_id,day,user_id)
);
-- Completed and cancelled jobs must not be sent again by history processing.
CREATE FUNCTION memory_retire() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 INSERT INTO memory_excluded_sources(space_id,message_id)
 SELECT OLD.space_id,r.user_message_id FROM chat_runs r JOIN messages m ON m.id=r.user_message_id
 JOIN memory_spaces s ON s.id=OLD.space_id WHERE r.id=OLD.run_id ON CONFLICT DO NOTHING;
 RETURN OLD;
END $$;
CREATE TRIGGER memory_retired AFTER DELETE ON memory_jobs FOR EACH ROW EXECUTE FUNCTION memory_retire();
CREATE FUNCTION memory_capture() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF NEW.status='completed' AND OLD.status IS DISTINCT FROM NEW.status AND NEW.memory_mode='write' THEN
 INSERT INTO memory_jobs(space_id,run_id,epoch,due_at)
 SELECT s.id,NEW.id,s.epoch,now()+interval '10 minutes'
 FROM conversations c JOIN memory_spaces s ON s.organization_id=c.organization_id
 AND s.project_id IS NOT DISTINCT FROM c.project_id AND (s.user_id IS NULL OR s.user_id=NEW.owner_id)
 JOIN feature_flags f ON f.organization_id=c.organization_id
 JOIN memory_settings ms ON ms.organization_id=c.organization_id
 WHERE c.id=NEW.conversation_id AND (s.project_id IS NULL OR EXISTS(SELECT 1 FROM memory_spaces personal WHERE personal.user_id=NEW.owner_id AND personal.organization_id=c.organization_id AND personal.enabled AND personal.collect))
 AND NOT EXISTS(SELECT 1 FROM memory_excluded_sources x WHERE x.space_id=s.id AND x.message_id=NEW.user_message_id)
 AND EXISTS(SELECT 1 FROM messages msg WHERE msg.id=NEW.user_message_id AND msg.memory_mode='write')
 AND NOT EXISTS(SELECT 1 FROM schedule_runs WHERE chat_run_id=NEW.id) AND s.enabled AND s.collect AND f.flags->>'memory'='true' AND ms.config->'extract'->>'model' IS NOT NULL
 ON CONFLICT DO NOTHING;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER memory_completed AFTER UPDATE OF status ON chat_runs FOR EACH ROW EXECUTE FUNCTION memory_capture();
CREATE FUNCTION memory_shared() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE memory_spaces SET personal_preferences=false,summary='[]' WHERE project_id=NEW.project_id;
 RETURN NEW;
END $$;
CREATE TRIGGER memory_project_shared AFTER INSERT ON project_members FOR EACH ROW EXECUTE FUNCTION memory_shared();
CREATE FUNCTION memory_move() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 IF OLD.project_id IS DISTINCT FROM NEW.project_id OR OLD.owner_id<>NEW.owner_id THEN
 DELETE FROM memory_items WHERE message_id IN (SELECT id FROM messages WHERE conversation_id=NEW.id) OR evidence_id IN (SELECT id FROM messages WHERE conversation_id=NEW.id);
 DELETE FROM memory_jobs WHERE run_id IN (SELECT id FROM chat_runs WHERE conversation_id=NEW.id);
 UPDATE messages SET memory_mode='off' WHERE conversation_id=NEW.id;
 UPDATE chat_runs SET memory_mode='off' WHERE conversation_id=NEW.id;
 END IF;
 RETURN NEW;
END $$;
CREATE TRIGGER memory_moved AFTER UPDATE OF project_id,owner_id ON conversations FOR EACH ROW EXECUTE FUNCTION memory_move();
CREATE FUNCTION memory_invalidate() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
 UPDATE memory_spaces SET summary='[]' WHERE id=COALESCE(NEW.space_id,OLD.space_id) AND summary <> '[]'::jsonb;
 RETURN NULL;
END $$;
CREATE TRIGGER memory_changed AFTER INSERT OR UPDATE OR DELETE ON memory_items FOR EACH ROW EXECUTE FUNCTION memory_invalidate();
`.execute(db);
  },
  async down(db) {
    await sql`DROP TRIGGER memory_project_shared ON project_members;
DROP FUNCTION memory_shared();
DROP TRIGGER memory_completed ON chat_runs;
DROP TRIGGER memory_moved ON conversations;
DROP TABLE IF EXISTS memory_vectors;
DROP TABLE memory_jobs,memory_calls,memory_excluded_sources,memory_exclusions,memory_versions,memory_metrics,memory_usage,memory_items,memory_spaces,memory_settings;
DROP FUNCTION memory_retire(),memory_capture(),memory_move(),memory_invalidate();
DROP INDEX memory_chat_search,memory_run_user,memory_run_chat;
DROP FUNCTION memory_document(text);
ALTER TABLE chat_runs DROP COLUMN memory_mode;
ALTER TABLE messages DROP COLUMN memory_mode;`.execute(db);
  },
};
