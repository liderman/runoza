import type { Readable } from "node:stream";
import type { StorageService } from "@runoza/storage";
import { setTimeout as delay } from "node:timers/promises";
import { randomUUID } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { sql } from "@runoza/db";
import { AuthError, fail, digest, rateLimit, audit } from "@runoza/auth";
import { owned } from "@runoza/chat";
import {
  workspaceOwner,
  conversationWorkspaceAccess,
  desktopScope,
} from "@runoza/execution";
import { uuid, object } from "@runoza/contracts";
import type { AuthContext } from "./auth.ts";
import { assertRollbackIdle } from "@runoza/resources";
export async function registerWorkspace(
  app: FastifyInstance,
  ctx: AuthContext,
  storage?: StorageService,
) {
  const { db } = ctx;
  const params = object({ id: uuid });
  app.get<{ Params: { id: string }; Querystring: { path: string } }>(
    "/api/v1/conversations/:id/agent-file",
    {
      schema: {
        params,
        querystring: object({ path: { type: "string", maxLength: 200 } }),
      },
    },
    async (req, reply) => {
      const u = await ctx.identity(req);
      await owned(db, u, req.params.id);
      const file = (
        await sql<{
          content: Buffer;
        }>`SELECT content FROM agent_files WHERE conversation_id=${req.params.id}::uuid AND owner_id=${u.id}::uuid AND path=${req.query.path}`.execute(
          db,
        )
      ).rows[0];
      if (!file) fail(404, "NOT_FOUND");
      reply
        .header("content-type", "application/octet-stream")
        .header(
          "content-disposition",
          "attachment; filename*=UTF-8''" +
            encodeURIComponent(req.query.path.split("/").at(-1)!),
        )
        .header("x-content-type-options", "nosniff");
      return reply.send(file.content);
    },
  );
  async function enqueue(
    u: Awaited<ReturnType<AuthContext["identity"]>>,
    conversationId: string,
    scopeId: string,
    requestId: string,
    operation: string,
    args: object,
    hash: string,
    generation?: string,
  ) {
    return db.transaction().execute(async (trx) => {
      await sql`SELECT id FROM users WHERE id=${u.id}::uuid FOR UPDATE`.execute(
        trx,
      );
      const old = (
        await sql<{
          request_hash: string;
          actor_id: string;
        }>`SELECT request_hash,actor_id FROM workspace_requests WHERE id=${requestId}::uuid`.execute(
          trx,
        )
      ).rows[0];
      if (old) {
        if (old.actor_id !== u.id || old.request_hash !== hash)
          fail(409, "IDEMPOTENCY_CONFLICT");
        return { id: requestId, repeated: true };
      }
      await sql`SELECT id FROM conversations WHERE id=${conversationId}::uuid FOR UPDATE`.execute(
        trx,
      );
      await assertRollbackIdle(trx, conversationId);
      const e =
        operation === "workspace.open"
          ? { generation: randomUUID() }
          : await conversationWorkspaceAccess(trx, u.id, conversationId);
      if (generation && generation !== e.generation) fail(409, "LEASE_LOST");
      const n = (
        await sql<{
          n: number;
        }>`SELECT count(*)::int AS n FROM workspace_requests WHERE conversation_id=${conversationId}::uuid AND status IN ('queued','running')`.execute(
          trx,
        )
      ).rows[0]!.n;
      if (n >= 20) fail(429, "RATE_LIMITED");
      await sql`INSERT INTO workspace_requests(id,conversation_id,actor_id,generation,operation,arguments,request_hash) VALUES (${requestId}::uuid,${conversationId}::uuid,${u.id}::uuid,${e.generation}::uuid,${operation},${JSON.stringify(args)}::jsonb,${hash})`.execute(
        trx,
      );
      if (
        ![
          "terminal.input",
          "terminal.resize",
          "files.list",
          "files.read",
        ].includes(operation)
      )
        await audit(trx, u, "workspace." + operation, scopeId);
      return { id: requestId };
    });
  }
  app.put<{
    Params: { id: string };
    Querystring: { requestId: string; path: string; size: number };
    Body: Readable;
  }>(
    "/api/v1/conversations/:id/workspace/upload",
    {
      bodyLimit: 10485760,
      schema: {
        params,
        querystring: object(
          {
            requestId: uuid,
            path: { type: "string", minLength: 1, maxLength: 512 },
            size: { type: "integer", minimum: 0, maximum: 10485760 },
          },
          ["requestId", "path", "size"],
        ),
      },
    },
    async (req) => {
      if (!storage) fail(503, "STORAGE_UNAVAILABLE");
      const u = await ctx.identity(req);
      const { id } = req.params;
      const { requestId, path, size } = req.query;
      if (
        req.headers["content-type"] !== "application/octet-stream" ||
        path.includes("\0") ||
        path.split("/").some((part) => !part || part === "." || part === "..")
      )
        fail(400, "INVALID_REQUEST");
      await rateLimit(db, "upload:" + u.id, 60);
      await owned(db, u, id, true);
      const { generation } = await conversationWorkspaceAccess(db, u.id, id);
      const check = async () => {
        const actor = await ctx.identity(req);
        if (
          actor.id !== u.id ||
          (await conversationWorkspaceAccess(db, u.id, id)).generation !==
            generation
        )
          fail(409, "LEASE_LOST");
      };
      // Only a server-generated key enters the job. The worker removes the staging object.
      const key = "workspace-uploads/" + randomUUID();
      const controller = new AbortController();
      const abort = () => controller.abort();
      req.raw.once("aborted", abort);
      let queued = false;
      try {
        const { sha256 } = await storage.put(
          key,
          req.body,
          size,
          async () => {},
          check,
          AbortSignal.any([controller.signal, AbortSignal.timeout(120000)]),
        );
        await check();
        const hash = digest(
          JSON.stringify([id, "files.upload", generation, path, size, sha256]),
        );
        const job = await enqueue(
          u,
          id,
          id,
          requestId,
          "files.upload",
          { path, key, size, sha256 },
          hash,
          generation,
        );
        queued = !("repeated" in job);
        return { id: job.id };
      } finally {
        req.raw.off("aborted", abort);
        if (!queued) await storage.remove(key).catch(() => {});
      }
    },
  );
  for (const kind of ["runs", "conversations"]) {
    async function owner(req: Parameters<typeof ctx.identity>[0], id: string) {
      const u = await ctx.identity(req);
      let conversationId = id;
      if (kind === "runs") {
        const r = (
          await sql<{
            conversation_id: string;
          }>`SELECT conversation_id FROM chat_runs WHERE id=${id}::uuid`.execute(
            db,
          )
        ).rows[0];
        if (!r) fail(404, "NOT_FOUND");
        conversationId = r.conversation_id;
      }
      await owned(db, u, conversationId, true);
      await workspaceOwner(db, u.id, conversationId);
      return { u, conversationId };
    }
    // A user-initiated read, independent of chat messages. The worker transfers
    // just one page at a time. Never leave completed binary payloads in the queue.
    app.post<{
      Params: { id: string };
      Body: { path: string; offset: number; desktopId: string | null };
    }>(
      `/api/v1/${kind}/:id/workspace/download`,
      {
        schema: {
          params,
          body: object({
            path: { type: "string", minLength: 1, maxLength: 512 },
            offset: {
              type: "integer",
              minimum: 0,
              maximum: Number.MAX_SAFE_INTEGER,
            },
            desktopId: { anyOf: [uuid, { type: "null" }] },
          }),
        },
      },
      async (req, reply) => {
        const { u, conversationId } = await owner(req, req.params.id);
        await rateLimit(db, "download:" + u.id, 1200, 60);
        const id = randomUUID();
        await db.transaction().execute(async (trx) => {
          await sql`SELECT id FROM conversations WHERE id=${conversationId}::uuid FOR UPDATE`.execute(
            trx,
          );
          await assertRollbackIdle(trx, conversationId);
          const queued =
            await sql`SELECT id FROM workspace_requests WHERE conversation_id=${conversationId}::uuid AND status IN ('queued','running') LIMIT 20`.execute(
              trx,
            );
          if (queued.rows.length >= 20) fail(429, "RATE_LIMITED");
          await sql`INSERT INTO workspace_requests(id,conversation_id,actor_id,generation,operation,arguments,request_hash) VALUES (${id}::uuid,${conversationId}::uuid,${u.id}::uuid,${id}::uuid,'files.download',${JSON.stringify(req.body)}::jsonb,${digest(id)})`.execute(
            trx,
          );
        });
        try {
          for (let i = 0; i < 1300 && !reply.raw.destroyed; i++) {
            const item = (
              await sql<{
                status: string;
                result: unknown;
                error_code: string;
              }>`SELECT status,result,error_code FROM workspace_requests WHERE id=${id}::uuid AND status IN ('completed','failed')`.execute(
                db,
              )
            ).rows[0];
            if (item) {
              if (item.status === "failed")
                fail(409, item.error_code || "FILE_UNAVAILABLE");
              await owner(req, req.params.id);
              return item.result;
            }
            await delay(i < 10 ? 40 : 100);
          }
          fail(504, "EXECUTION_TIMEOUT");
        } finally {
          await sql`DELETE FROM workspace_requests WHERE id=${id}::uuid`.execute(
            db,
          );
        }
      },
    );
    app.get<{ Params: { id: string } }>(
      `/api/v1/${kind}/:id/workspace`,
      { schema: { params } },
      async (req) => {
        const { u, conversationId } = await owner(req, req.params.id);
        const target = await desktopScope(db, conversationId);
        let environment;
        try {
          environment = await conversationWorkspaceAccess(
            db,
            u.id,
            conversationId,
          );
        } catch (e) {
          if (!(e instanceof AuthError)) throw e;
          return {
            state: target ? "offline" : "suspended",
            location: target?.name,
            target: target ? "desktop" : "server",
            expiresAt: null,
            terminals: [],
            persistent: true,
          };
        }
        return {
          canExport: Boolean(
            (
              await sql`SELECT id FROM chat_runs WHERE conversation_id=${conversationId}::uuid LIMIT 1`.execute(
                db,
              )
            ).rows.length,
          ),
          state: environment.state,
          location: target?.name,
          target: target ? "desktop" : "server",
          expiresAt: environment.expires_at,
          terminals: (
            await sql`SELECT id,status,output,seq FROM terminal_sessions WHERE conversation_id=${conversationId}::uuid AND generation=${environment.generation}::uuid ORDER BY created_at`.execute(
              db,
            )
          ).rows,
        };
      },
    );
    app.post<{
      Params: { id: string };
      Body: {
        requestId: string;
        operation: string;
        path?: string;
        text?: string;
        expectedHash?: string | null;
        terminalId?: string;
        cols?: number;
        rows?: number;
      };
    }>(
      `/api/v1/${kind}/:id/workspace/actions`,
      {
        schema: {
          params,
          body: object(
            {
              requestId: uuid,
              operation: {
                enum: [
                  "workspace.open",
                  "terminal.open",
                  "terminal.reconnect",
                  "terminal.input",
                  "terminal.resize",
                  "terminal.close",
                  "files.list",
                  "files.read",
                  "files.write",
                  "files.mkdir",
                  "files.export",
                  "environment.close",
                ],
              },
              path: { type: "string", maxLength: 512 },
              text: { type: "string", maxLength: 60000 },
              expectedHash: {
                type: ["string", "null"],
                maxLength: 128,
              },
              terminalId: uuid,
              cols: { type: "integer", minimum: 20, maximum: 240 },
              rows: { type: "integer", minimum: 5, maximum: 100 },
            },
            ["requestId", "operation"],
          ),
        },
      },
      async (req) => {
        const { u, conversationId } = await owner(req, req.params.id);
        await rateLimit(db, "workspace:" + u.id, 1200, 60);
        const { requestId, operation, ...args } = req.body;
        if (operation.startsWith("files.") && args.path === undefined)
          fail(400, "INVALID_REQUEST");
        if (
          [
            "terminal.input",
            "terminal.resize",
            "terminal.close",
            "terminal.reconnect",
          ].includes(operation) &&
          !args.terminalId
        )
          fail(400, "INVALID_REQUEST");
        if (
          ["terminal.input", "files.write"].includes(operation) &&
          args.text === undefined
        )
          fail(400, "INVALID_REQUEST");
        if (
          operation === "terminal.input" &&
          Buffer.byteLength(args.text!) > 4096
        )
          fail(400, "INVALID_REQUEST");
        if (operation === "terminal.resize" && (!args.cols || !args.rows))
          fail(400, "INVALID_REQUEST");
        if (operation === "files.write" && args.expectedHash === undefined)
          fail(400, "INVALID_REQUEST");
        const hash = digest(
          JSON.stringify([
            req.params.id,
            operation,
            args.path,
            args.text,
            args.expectedHash,
            args.terminalId,
            args.cols,
            args.rows,
          ]),
        );
        const result = await enqueue(
          u,
          conversationId,
          req.params.id,
          requestId,
          operation,
          args,
          hash,
        );
        return { id: result.id };
      },
    );
    app.get<{ Params: { id: string; actionId: string } }>(
      `/api/v1/${kind}/:id/workspace/actions/:actionId`,
      { schema: { params: object({ id: uuid, actionId: uuid }) } },
      async (req) => {
        const { u, conversationId } = await owner(req, req.params.id);
        const job = (
          await sql`SELECT id,status,result,error_code FROM workspace_requests WHERE id=${req.params.actionId}::uuid AND conversation_id=${conversationId}::uuid AND actor_id=${u.id}::uuid AND operation NOT IN ('rollback.preview','rollback.apply','files.download')`.execute(
            db,
          )
        ).rows[0];
        if (!job) fail(404, "NOT_FOUND");
        return job;
      },
    );
  }
}
