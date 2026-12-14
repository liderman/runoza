import { sql } from "kysely";
import type { Migration } from "kysely/migration";

// The global switch is shared, but provider credentials belong to one organization.
export const captchaModelMigration: Migration = {
  async up(db) {
    await sql`CREATE TABLE browser_captcha_models (
      organization_id uuid PRIMARY KEY REFERENCES organizations(id) ON DELETE CASCADE,
      provider_id uuid NOT NULL,
      model text NOT NULL,
      FOREIGN KEY (provider_id,model) REFERENCES provider_models(provider_id,id) ON DELETE CASCADE
    )`.execute(db);
  },
  async down(db) {
    await sql`DROP TABLE browser_captcha_models`.execute(db);
  },
};
