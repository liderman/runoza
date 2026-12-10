import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const browserMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE chat_runs ADD COLUMN browser_device_id uuid REFERENCES desktop_devices(id), ADD COLUMN browser_grant_id uuid, ADD CONSTRAINT chat_run_browser_scope CHECK ((browser_device_id IS NULL) = (browser_grant_id IS NULL))`.execute(
      db,
    );
    await sql`ALTER TABLE desktop_jobs ALTER COLUMN workspace_id DROP NOT NULL, ADD COLUMN browser_run_id uuid REFERENCES chat_runs(id) ON DELETE CASCADE, ADD CONSTRAINT desktop_job_scope CHECK ((workspace_id IS NOT NULL AND browser_run_id IS NULL AND operation <> 'browser.action') OR (workspace_id IS NULL AND browser_run_id IS NOT NULL AND operation = 'browser.action'))`.execute(
      db,
    );
  },
  async down(db) {
    await sql`DELETE FROM desktop_jobs WHERE browser_run_id IS NOT NULL`.execute(
      db,
    );
    await sql`ALTER TABLE desktop_jobs DROP CONSTRAINT desktop_job_scope, DROP COLUMN browser_run_id, ALTER COLUMN workspace_id SET NOT NULL`.execute(
      db,
    );
    await sql`ALTER TABLE chat_runs DROP CONSTRAINT chat_run_browser_scope, DROP COLUMN browser_grant_id, DROP COLUMN browser_device_id`.execute(
      db,
    );
  },
};
