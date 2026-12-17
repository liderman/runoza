import { sql } from "kysely";
import type { Migration } from "kysely/migration";
export const runLimitsMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE assistant_settings DROP CONSTRAINT assistant_settings_max_agent_steps_check, ADD CONSTRAINT assistant_settings_max_agent_steps_check CHECK(max_agent_steps BETWEEN 0 AND 1000000), ALTER COLUMN max_agent_steps SET DEFAULT 600, ADD COLUMN agent_limits jsonb NOT NULL DEFAULT '{}'`.execute(
      db,
    );
    // Replace the previous shipped default, keeping custom positive ceilings.
    await sql`UPDATE assistant_settings SET max_agent_steps=600 WHERE max_agent_steps=0`.execute(
      db,
    );
    await sql`ALTER TABLE chat_runs ADD COLUMN main_steps integer NOT NULL DEFAULT 0, ALTER COLUMN max_agent_steps SET DEFAULT 600`.execute(
      db,
    );
  },
  async down(db) {
    await sql`ALTER TABLE chat_runs DROP COLUMN main_steps, ALTER COLUMN max_agent_steps SET DEFAULT 0`.execute(
      db,
    );
    await sql`UPDATE assistant_settings SET max_agent_steps=CASE WHEN max_agent_steps=600 THEN 0 ELSE least(max_agent_steps,500) END`.execute(
      db,
    );
    await sql`ALTER TABLE assistant_settings DROP COLUMN agent_limits, ALTER COLUMN max_agent_steps SET DEFAULT 0, DROP CONSTRAINT assistant_settings_max_agent_steps_check, ADD CONSTRAINT assistant_settings_max_agent_steps_check CHECK(max_agent_steps BETWEEN 0 AND 500)`.execute(
      db,
    );
  },
};
