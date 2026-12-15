import { z } from "zod";
import { withTenant } from "./db.js";
const Id = z.object({ id: z.string().uuid() });
const NewArticle = z.object({ title: z.string().min(1).max(300), body: z.string().min(1).max(200000) });
const NewVersion = z.object({ body: z.string().min(1).max(200000) });
const Decision = z.object({
    decision: z.enum(["APPROVED", "CHANGES", "REJECTED"]),
    note: z.string().max(2000).optional(),
});
const audit = (c, req, action, id, detail = {}) => c.query("INSERT INTO audit_logs (tenant_id, actor_id, action, entity, entity_id, detail) VALUES ($1,$2,$3,'article',$4,$5)", [req.user.tenantId, req.user.sub, action, id, JSON.stringify(detail)]);
export function registerArticles(app, pool, guard) {
    // Crear artículo (versión 1) a partir de un expediente
    app.post("/case-files/:id/articles", { preHandler: guard("cases.manage") }, async (req, reply) => {
        const p = Id.safeParse(req.params);
        const b = NewArticle.safeParse(req.body);
        if (!p.success || !b.success)
            return reply.code(400).send({ error: "datos_invalidos" });
        return withTenant(pool, req.user.tenantId, async (c) => {
            const cf = await c.query("SELECT 1 FROM case_files WHERE id = $1", [p.data.id]);
            if (!cf.rowCount)
                return reply.code(404).send({ error: "no_encontrado" });
            const a = await c.query("INSERT INTO articles (tenant_id, case_file_id, title, created_by) VALUES ($1,$2,$3,$4) RETURNING id, title, status, current_version", [req.user.tenantId, p.data.id, b.data.title, req.user.sub]);
            await c.query("INSERT INTO article_versions (tenant_id, article_id, version, body, created_by) VALUES ($1,$2,1,$3,$4)", [req.user.tenantId, a.rows[0].id, b.data.body, req.user.sub]);
            await audit(c, req, "create", a.rows[0].id, { version: 1 });
            return reply.code(201).send(a.rows[0]);
        });
    });
    // Nueva versión. Si el artículo estaba aprobado, la aprobación deja de ser válida.
    app.post("/articles/:id/versions", { preHandler: guard("cases.manage") }, async (req, reply) => {
        const p = Id.safeParse(req.params);
        const b = NewVersion.safeParse(req.body);
        if (!p.success || !b.success)
            return reply.code(400).send({ error: "datos_invalidos" });
        return withTenant(pool, req.user.tenantId, async (c) => {
            const a = await c.query("SELECT status, current_version FROM articles WHERE id = $1 FOR UPDATE", [p.data.id]);
            if (!a.rowCount)
                return reply.code(404).send({ error: "no_encontrado" });
            const prev = a.rows[0].status;
            if (prev === "REJECTED")
                return reply.code(409).send({ error: "articulo_rechazado" });
            const next = a.rows[0].current_version + 1;
            await c.query("INSERT INTO article_versions (tenant_id, article_id, version, body, created_by) VALUES ($1,$2,$3,$4,$5)", [req.user.tenantId, p.data.id, next, b.data.body, req.user.sub]);
            await c.query("UPDATE articles SET current_version = $2, status = 'DRAFT' WHERE id = $1", [p.data.id, next]);
            const invalidada = prev === "APPROVED";
            await audit(c, req, "new_version", p.data.id, { version: next, aprobacion_invalidada: invalidada });
            return reply.code(201).send({ id: p.data.id, version: next, status: "DRAFT", aprobacion_invalidada: invalidada });
        });
    });
    // Enviar a revisión humana
    app.post("/articles/:id/submit", { preHandler: guard("cases.manage") }, async (req, reply) => {
        const p = Id.safeParse(req.params);
        if (!p.success)
            return reply.code(400).send({ error: "datos_invalidos" });
        return withTenant(pool, req.user.tenantId, async (c) => {
            const a = await c.query("SELECT status FROM articles WHERE id = $1 FOR UPDATE", [p.data.id]);
            if (!a.rowCount)
                return reply.code(404).send({ error: "no_encontrado" });
            if (a.rows[0].status !== "DRAFT")
                return reply.code(409).send({ error: "solo_borradores", status: a.rows[0].status });
            await c.query("UPDATE articles SET status = 'IN_REVIEW' WHERE id = $1", [p.data.id]);
            await audit(c, req, "submit", p.data.id);
            return { id: p.data.id, status: "IN_REVIEW" };
        });
    });
    // Decisión editorial: solo con facultad editorial; queda ligada a la versión revisada y a la persona
    app.post("/articles/:id/decision", { preHandler: guard("editorial.approve") }, async (req, reply) => {
        const p = Id.safeParse(req.params);
        const b = Decision.safeParse(req.body);
        if (!p.success || !b.success)
            return reply.code(400).send({ error: "datos_invalidos" });
        return withTenant(pool, req.user.tenantId, async (c) => {
            const a = await c.query("SELECT status, current_version FROM articles WHERE id = $1 FOR UPDATE", [p.data.id]);
            if (!a.rowCount)
                return reply.code(404).send({ error: "no_encontrado" });
            if (a.rows[0].status !== "IN_REVIEW")
                return reply.code(409).send({ error: "no_esta_en_revision", status: a.rows[0].status });
            const v = await c.query("SELECT id FROM article_versions WHERE article_id = $1 AND version = $2", [p.data.id, a.rows[0].current_version]);
            await c.query("INSERT INTO editorial_decisions (tenant_id, article_id, version_id, decision, decided_by, note) VALUES ($1,$2,$3,$4,$5,$6)", [req.user.tenantId, p.data.id, v.rows[0].id, b.data.decision, req.user.sub, b.data.note ?? null]);
            const status = b.data.decision === "APPROVED" ? "APPROVED" : b.data.decision === "CHANGES" ? "CHANGES_REQUESTED" : "REJECTED";
            await c.query("UPDATE articles SET status = $2 WHERE id = $1", [p.data.id, status]);
            await audit(c, req, "decision", p.data.id, { decision: b.data.decision, version: a.rows[0].current_version });
            return { id: p.data.id, status, version: a.rows[0].current_version };
        });
    });
    // Consultar artículo con versión vigente, historial y decisiones
    app.get("/articles/:id", { preHandler: guard("materials.read") }, async (req, reply) => {
        const p = Id.safeParse(req.params);
        if (!p.success)
            return reply.code(400).send({ error: "datos_invalidos" });
        return withTenant(pool, req.user.tenantId, async (c) => {
            const a = await c.query("SELECT id, case_file_id, title, status, current_version FROM articles WHERE id = $1", [p.data.id]);
            if (!a.rowCount)
                return reply.code(404).send({ error: "no_encontrado" });
            const cur = await c.query("SELECT body FROM article_versions WHERE article_id = $1 AND version = $2", [p.data.id, a.rows[0].current_version]);
            const vs = await c.query("SELECT version, created_at FROM article_versions WHERE article_id = $1 ORDER BY version", [p.data.id]);
            const ds = await c.query(`SELECT d.decision, d.note, d.decided_by, d.created_at, v.version
           FROM editorial_decisions d JOIN article_versions v ON v.id = d.version_id
          WHERE d.article_id = $1 ORDER BY d.created_at`, [p.data.id]);
            return { ...a.rows[0], body: cur.rows[0]?.body, versions: vs.rows, decisions: ds.rows };
        });
    });
}
