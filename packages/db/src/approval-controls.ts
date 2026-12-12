import { sql } from "kysely";
import type { Migration } from "kysely/migration";
export const approvalControls: Migration = {
  async up(db) {
    await sql`ALTER TABLE permission_grants ADD COLUMN lifetime text NOT NULL DEFAULT 'month', ADD COLUMN run_limit uuid REFERENCES chat_runs ON DELETE CASCADE, ADD COLUMN client_id uuid, ADD COLUMN blocked boolean NOT NULL DEFAULT false`.execute(
      db,
    );
    await sql`ALTER TABLE permission_decisions ADD COLUMN initial_reason text, ADD COLUMN suggestion_key text`.execute(
      db,
    );
    await sql`CREATE INDEX permission_suggestions ON permission_decisions(suggestion_key,created_at) WHERE suggestion_key IS NOT NULL`.execute(
      db,
    );
    await sql`CREATE TABLE permission_muted(owner_id uuid REFERENCES users ON DELETE CASCADE,scope_key text,PRIMARY KEY(owner_id,scope_key))`.execute(
      db,
    );
    await sql`ALTER TABLE chat_runs ADD COLUMN approval_signals text[] NOT NULL DEFAULT '{}'`.execute(
      db,
    );
    await sql`WITH retired AS (UPDATE permission_grants SET revoked_at=now() WHERE revoked_at IS NULL AND left(tool,8)='browser_' AND matcher IS NULL RETURNING id)
 UPDATE code_actions SET status='pending',decided_at=NULL WHERE status='approved' AND id IN(SELECT action_id FROM permission_decisions WHERE grant_id IN (SELECT id FROM retired))`.execute(
      db,
    );
  },
  async down(db) {
    await sql`DELETE FROM permission_grants WHERE blocked OR lifetime<>'month'`.execute(
      db,
    );
    await sql`ALTER TABLE permission_grants DROP COLUMN blocked,DROP COLUMN run_limit,DROP COLUMN client_id,DROP COLUMN lifetime`.execute(
      db,
    );
    await sql`ALTER TABLE permission_decisions DROP COLUMN initial_reason,DROP COLUMN suggestion_key`.execute(
      db,
    );
    await sql`DROP TABLE permission_muted`.execute(db);
    await sql`ALTER TABLE chat_runs DROP COLUMN approval_signals`.execute(db);
  },
};
