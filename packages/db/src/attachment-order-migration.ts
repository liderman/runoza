import { sql } from "kysely";
import type { Migration } from "kysely/migration";

export const attachmentOrderMigration: Migration = {
  async up(db) {
    await sql`ALTER TABLE message_attachments ADD COLUMN ordinal integer`.execute(
      db,
    );
  },
  async down(db) {
    await sql`ALTER TABLE message_attachments DROP COLUMN ordinal`.execute(db);
  },
};
