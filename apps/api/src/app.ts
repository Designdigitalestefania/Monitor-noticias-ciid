import Fastify from "fastify";
import jwt from "@fastify/jwt";
import bcrypt from "bcryptjs";
import type pg from "pg";
import { z } from "zod";
import {
  can, canTransition, EditorialStateSchema, HUMAN_ONLY_TARGETS, type Role, type Permission,
} from "@ciid/contracts";
import { withTenant } from "./db.js";
import { registerArticles } from "./articles.js";

declare module "@fastify/jwt" {
  interface FastifyJWT {
    payload: { sub: string; tenantId: string; role: Role };
    user: { sub: string; tenantId: string; role: Role };
  }
}

export interface AppDeps { pool: pg.Pool; jwtSecret: string }

const LoginBody = z.object({
  email: z.string().email(),
  password: z.string().min(1),
  tenantSlug: z.string().min(1),
});
const CreateCaseBody = z.object({ title: z.string().min(1).max(300) });
const TransitionBody = z.object({ to: EditorialStateSchema });
const IdParam = z.object({ id: z.string().uuid() });

export function buildApp({ pool, jwtSecret }: AppDeps) {
  const app = Fastify({ logger: false });
  app.register(jwt, { secret: jwtSecret, sign: { expiresIn: "8h" } });

  // Autenticación + permiso. El tenant sale del token firmado por el servidor.
  const guard = (perm: Permission) => async (req: any, reply: any) => {
    try { await req.jwtVerify(); }
    catch { return reply.code(401).send({ error: "no_autenticado" }); }
    if (!can(req.user.role, perm)) return reply.code(403).send({ error: "sin_permiso" });
  };

  app.get("/health", async () => ({ ok: true }));

  app.post("/auth/login", async (req, reply) => {
    const body = LoginBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "datos_invalidos" });
    const { email, password, tenantSlug } = body.data;
    const { rows } = await pool.query(
      `SELECT u.id AS user_id, u.password_hash, m.role, t.id AS tenant_id
         FROM users u
         JOIN tenant_memberships m ON m.user_id = u.id
         JOIN tenants t ON t.id = m.tenant_id
        WHERE u.email = $1 AND t.slug = $2`,
      [email, tenantSlug],
    );
    const row = rows[0];
    const ok = row ? await bcrypt.compare(password, row.password_hash) : false;
    if (!row || !ok) return reply.code(401).send({ error: "credenciales_invalidas" });
    const token = app.jwt.sign({ sub: row.user_id, tenantId: row.tenant_id, role: row.role });
    return { token };
  });

  app.get("/case-files", { preHandler: guard("materials.read") }, async (req) => {
    return withTenant(pool, req.user.tenantId, async (c) => {
      const { rows } = await c.query(
        "SELECT id, title, state, created_at FROM case_files ORDER BY created_at DESC LIMIT 100",
      );
      return { items: rows };
    });
  });

  app.post("/case-files", { preHandler: guard("cases.manage") }, async (req, reply) => {
    const body = CreateCaseBody.safeParse(req.body);
    if (!body.success) return reply.code(400).send({ error: "datos_invalidos" });
    return withTenant(pool, req.user.tenantId, async (c) => {
      const { rows } = await c.query(
        "INSERT INTO case_files (tenant_id, title, created_by) VALUES ($1,$2,$3) RETURNING id, title, state",
        [req.user.tenantId, body.data.title, req.user.sub],
      );
      await c.query(
        "INSERT INTO audit_logs (tenant_id, actor_id, action, entity, entity_id) VALUES ($1,$2,'create','case_file',$3)",
        [req.user.tenantId, req.user.sub, rows[0].id],
      );
      return reply.code(201).send(rows[0]);
    });
  });

  app.post("/case-files/:id/transition", { preHandler: guard("cases.manage") }, async (req, reply) => {
    const params = IdParam.safeParse(req.params);
    const body = TransitionBody.safeParse(req.body);
    if (!params.success || !body.success) return reply.code(400).send({ error: "datos_invalidos" });
    const { to } = body.data;

    // Aprobar, rechazar, pedir cambios, programar y publicar: solo con facultad editorial.
    if (HUMAN_ONLY_TARGETS.includes(to)) {
      if (!can(req.user.role, "editorial.approve")) return reply.code(403).send({ error: "sin_facultad_editorial" });
      if ((to === "SCHEDULED" || to === "PUBLISHED") && !can(req.user.role, "publications.execute")) {
        return reply.code(403).send({ error: "sin_permiso_publicar" });
      }
    }

    return withTenant(pool, req.user.tenantId, async (c) => {
      const cur = await c.query("SELECT state FROM case_files WHERE id = $1 FOR UPDATE", [params.data.id]);
      if (cur.rowCount === 0) return reply.code(404).send({ error: "no_encontrado" }); // RLS oculta otros tenants
      const from = cur.rows[0].state;
      if (!canTransition(from, to)) return reply.code(409).send({ error: "transicion_invalida", from, to });
      await c.query("UPDATE case_files SET state = $1 WHERE id = $2", [to, params.data.id]);
      await c.query(
        "INSERT INTO audit_logs (tenant_id, actor_id, action, entity, entity_id, detail) VALUES ($1,$2,'transition','case_file',$3,$4)",
        [req.user.tenantId, req.user.sub, params.data.id, JSON.stringify({ from, to })],
      );
      return { id: params.data.id, from, to };
    });
  });

  registerArticles(app, pool, guard);
  return app;
}
