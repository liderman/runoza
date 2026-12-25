import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const deliveryMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE code_actions ADD COLUMN artifact jsonb`.execute(db);
    await sql`ALTER TABLE assistant_settings ALTER COLUMN max_agent_steps SET DEFAULT 2000`.execute(
      db,
    );
    await sql`ALTER TABLE chat_runs ALTER COLUMN max_agent_steps SET DEFAULT 2000`.execute(
      db,
    );
    await sql`CREATE INDEX code_action_publication ON code_actions(file_id) WHERE tool='publish_file' AND file_id IS NOT NULL`.execute(
      db,
    );
    await sql`CREATE INDEX delivery_message ON chat_runs(assistant_message_id)`.execute(
      db,
    );
    await sql`CREATE INDEX download_cleanup ON workspace_requests(created_at) WHERE operation='files.download'`.execute(
      db,
    );
    // Keep explicit alternatives and all existing run snapshots intact.
    await sql`UPDATE assistant_settings SET max_agent_steps=2000 WHERE max_agent_steps=600`.execute(
      db,
    );
    await sql`UPDATE assistant_settings SET agent_limits=jsonb_set(agent_limits,'{codeMinutes}','360') WHERE agent_limits->'codeMinutes'='60'::jsonb`.execute(
      db,
    );
  },
  async down(db) {
    await sql`UPDATE assistant_settings SET max_agent_steps=600 WHERE max_agent_steps=2000`.execute(
      db,
    );
    await sql`UPDATE assistant_settings SET agent_limits=jsonb_set(agent_limits,'{codeMinutes}','60') WHERE agent_limits->'codeMinutes'='360'::jsonb`.execute(
      db,
    );
    await sql`DROP INDEX download_cleanup`.execute(db);
    await sql`DROP INDEX delivery_message`.execute(db);
    await sql`DROP INDEX code_action_publication`.execute(db);
    await sql`ALTER TABLE code_actions DROP COLUMN artifact`.execute(db);
    await sql`ALTER TABLE assistant_settings ALTER COLUMN max_agent_steps SET DEFAULT 600`.execute(
      db,
    );
    await sql`ALTER TABLE chat_runs ALTER COLUMN max_agent_steps SET DEFAULT 600`.execute(
      db,
    );
  },
};
