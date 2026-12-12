import { sql } from "kysely";
import type { Migration } from "kysely/migration";
export const trustMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE chat_runs ADD COLUMN reviewer_calls bigint NOT NULL DEFAULT 0`.execute(
      db,
    );
    await sql`ALTER TABLE permission_settings ADD COLUMN secondary_provider_id uuid REFERENCES provider_connections(id) ON DELETE SET NULL, ADD COLUMN secondary_model text, ADD COLUMN reviewer_json boolean NOT NULL DEFAULT false`.execute(
      db,
    );
    await sql`ALTER TABLE permission_decisions ADD COLUMN review jsonb, ADD COLUMN review_calls smallint NOT NULL DEFAULT 0, ADD COLUMN trust_key text, ADD COLUMN bound_origin text`.execute(
      db,
    );
    await sql`UPDATE permission_decisions SET review_calls=1 WHERE source='arbiter' AND provider_id IS NOT NULL AND reason_code NOT IN ('POLICY_REQUIRES_HUMAN','ARBITER_BUDGET')`.execute(
      db,
    );
    await sql`UPDATE chat_runs r SET reviewer_calls=q.n FROM (SELECT a.run_id,sum(d.review_calls) AS n FROM permission_decisions d JOIN code_actions a ON a.id=d.action_id WHERE d.review_calls>0 GROUP BY a.run_id) q WHERE r.id=q.run_id AND r.status IN ('running','waiting_approval')`.execute(
      db,
    );
    await sql`CREATE TABLE permission_trust(
 organization_id uuid NOT NULL REFERENCES organizations ON DELETE CASCADE,
 owner_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
 target text NOT NULL, capabilities text[] NOT NULL,
 version uuid NOT NULL DEFAULT gen_random_uuid(),
 PRIMARY KEY(organization_id,owner_id,target))`.execute(db);
  },
  async down(db) {
    await sql`ALTER TABLE chat_runs DROP COLUMN reviewer_calls`.execute(db);
    await sql`UPDATE code_actions SET status='pending',decided_at=NULL WHERE status='approved' AND id IN (SELECT action_id FROM permission_decisions WHERE trust_key IS NOT NULL OR bound_origin IS NOT NULL)`.execute(
      db,
    );
    await sql`DROP TABLE permission_trust`.execute(db);
    await sql`ALTER TABLE permission_decisions DROP COLUMN review,DROP COLUMN review_calls,DROP COLUMN trust_key,DROP COLUMN bound_origin`.execute(
      db,
    );
    await sql`ALTER TABLE permission_settings DROP COLUMN secondary_provider_id,DROP COLUMN secondary_model,DROP COLUMN reviewer_json`.execute(
      db,
    );
  },
};
