import { randomUUID } from "node:crypto";
import type { FastifyInstance, FastifyRequest } from "fastify";
import { fail, rateLimit, secretBox } from "@runoza/auth";
import { object, uuid } from "@runoza/contracts";
import { sql } from "@runoza/db";
import { transcribeAudio } from "@runoza/providers";
import type { AuthContext } from "./auth.ts";

const MiB = 1024 * 1024;
type Recording = {
  session: string;
  provider: string;
  url: string;
  model: string;
  mime: string;
  parts: Blob[];
  size: number;
  expires: number;
  controller?: AbortController;
};

// MediaRecorder chunks form a single file. Keep the ordered stream in RAM
// only until finish/cancel. A lost tab must not leave an unbounded upload.
export function registerDictation(app: FastifyInstance, ctx: AuthContext) {
  const recordings = new Map<string, Recording>();
  function discard(id: string) {
    recordings.get(id)?.controller?.abort();
    recordings.delete(id);
  }
  const timer = setInterval(() => {
    for (const [id, r] of recordings) if (r.expires <= Date.now()) discard(id);
  }, 15000);
  timer.unref();
  app.addHook("onClose", async () => {
    clearInterval(timer);
    for (const id of recordings.keys()) discard(id);
  });
  async function config(org: string) {
    const row = (
      await sql<{
        id: string;
        model: string;
        kind: string;
        base_url: string;
        secret_ciphertext: string;
      }>`
      SELECT p.id,s.dictation_model AS model,p.kind,p.base_url,p.secret_ciphertext FROM assistant_settings s
      JOIN provider_connections p ON p.id=s.dictation_provider_id AND p.organization_id=s.organization_id
      WHERE s.organization_id=${org}::uuid AND p.enabled AND s.dictation_model IS NOT NULL`.execute(
        ctx.db,
      )
    ).rows[0];
    if (!row || !ctx.config.providerEncryptionKey)
      fail(409, "DICTATION_DISABLED");
    return row;
  }
  async function access(req: FastifyRequest, id: string) {
    const user = await ctx.identity(req);
    const r = recordings.get(id);
    if (!r || r.session !== user.session_id || r.expires <= Date.now())
      fail(404, "RECORDING_EXPIRED");
    return { user, r };
  }
  const base = "/api/v1/dictation";
  const params = object({ id: uuid });
  app.post<{ Body: { mime: string } }>(
    base,
    {
      schema: {
        body: object({
          mime: { enum: ["audio/webm", "audio/mp4", "audio/ogg"] },
        }),
      },
    },
    async (req) => {
      const u = await ctx.identity(req);
      await rateLimit(ctx.db, "dictation:" + u.id, 30, 60);
      const p = await config(u.organization_id);
      if (
        recordings.size >= 64 ||
        [...recordings.values()].filter((r) => r.session === u.session_id)
          .length >= 3
      )
        fail(429, "DICTATION_BUSY");
      const id = randomUUID();
      recordings.set(id, {
        session: u.session_id,
        provider: p.id,
        url: p.base_url,
        model: p.model,
        mime: req.body.mime,
        parts: [],
        size: 0,
        expires: Date.now() + 120000,
      });
      return { id };
    },
  );
  // Encapsulate the binary parser so file uploads keep their streaming parser.
  app.register(async (scoped) => {
    scoped.removeContentTypeParser("application/octet-stream");
    scoped.addContentTypeParser(
      "application/octet-stream",
      { parseAs: "buffer", bodyLimit: MiB },
      (_req, body, done) => done(null, body),
    );
    scoped.put<{ Params: { id: string; index: string }; Body: Buffer }>(
      base + "/:id/:index",
      {
        schema: {
          params: object({
            id: uuid,
            index: { type: "string", pattern: "^[0-9]{1,4}$" },
          }),
        },
      },
      async (req) => {
        const { id, index } = req.params;
        const { r } = await access(req, id);
        if (!Buffer.isBuffer(req.body) || !req.body.length)
          fail(400, "INVALID_AUDIO");
        if (r.controller || Number(index) !== r.parts.length)
          fail(409, "CHUNK_ORDER");
        const size = req.body.length;
        const total = [...recordings.values()].reduce(
          (sum, x) => sum + x.size,
          0,
        );
        if (
          r.parts.length >= 1200 ||
          r.size + size > 16 * MiB ||
          total + size > 64 * MiB
        ) {
          discard(id);
          fail(413, "AUDIO_LIMIT");
        }
        r.parts.push(new Blob([new Uint8Array(req.body)]));
        r.size += size;
        r.expires = Date.now() + 120000;
        return { ok: true };
      },
    );
  });
  app.delete<{ Params: { id: string } }>(
    base + "/:id",
    { schema: { params } },
    async (req) => {
      await access(req, req.params.id);
      discard(req.params.id);
      return { ok: true };
    },
  );
  app.post<{ Params: { id: string }; Body: { chunks: number } }>(
    base + "/:id/finish",
    {
      schema: {
        params,
        body: object({
          chunks: { type: "integer", minimum: 1, maximum: 1200 },
        }),
      },
    },
    async (req, reply) => {
      const { id } = req.params;
      const { user, r } = await access(req, id);
      if (r.controller || req.body.chunks !== r.parts.length)
        fail(409, "CHUNK_ORDER");
      const controller = (r.controller = new AbortController());
      const closed = () => controller.abort();
      reply.raw.once("close", closed);
      try {
        const current = await config(user.organization_id);
        // Do not silently reroute a recording after a settings change.
        if (
          current.id !== r.provider ||
          current.model !== r.model ||
          current.base_url !== r.url
        )
          fail(409, "DICTATION_CHANGED");
        const key = secretBox(ctx.config.providerEncryptionKey!).open(
          current.secret_ciphertext,
          "provider:" + current.id,
        );
        const text = await transcribeAudio(
          { kind: current.kind, base_url: current.base_url, key },
          r.model,
          new Blob(r.parts, { type: r.mime }),
          AbortSignal.any([controller.signal, AbortSignal.timeout(90000)]),
        ).catch(() => fail(502, "TRANSCRIPTION_FAILED"));
        await ctx.identity(req);
        return { text };
      } finally {
        reply.raw.off("close", closed);
        discard(id);
      }
    },
  );
}
