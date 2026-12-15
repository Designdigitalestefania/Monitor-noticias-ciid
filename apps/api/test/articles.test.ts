import { describe, it, expect, beforeAll, afterAll } from "vitest";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { loadEnv, required } from "../src/env.js";
import { createPool, withTenant } from "../src/db.js";
import { buildApp } from "../src/app.js";

loadEnv();
const admin = createPool(required("ADMIN_DATABASE_URL"));
const appPool = createPool(required("DATABASE_URL"));
const app = buildApp({ pool: appPool, jwtSecret: "test-secret" });

const sfx = randomUUID().slice(0, 8);
const PASS = "pruebas123";
let A = "", B = "", caseA = "", caseB = "";
let ed = "", per = "", edB = "";
let artId = "", artB = "";

async function mkTenant(slug: string) {
  return (await admin.query("INSERT INTO tenants (slug,name) VALUES ($1,$1) RETURNING id", [slug])).rows[0].id as string;
}
async function mkUser(tid: string, email: string, role: string) {
  const u = await admin.query("INSERT INTO users (email,password_hash) VALUES ($1,$2) RETURNING id", [email, await bcrypt.hash(PASS, 4)]);
  await admin.query("INSERT INTO tenant_memberships (tenant_id,user_id,role) VALUES ($1,$2,$3)", [tid, u.rows[0].id, role]);
}
async function login(email: string, slug: string) {
  return (await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASS, tenantSlug: slug } })).json().token as string;
}
const call = (method: any, url: string, token: string, payload?: any) =>
  app.inject({ method, url, headers: { authorization: `Bearer ${token}` }, payload });

beforeAll(async () => {
  A = await mkTenant(`fa-${sfx}`); B = await mkTenant(`fb-${sfx}`);
  await mkUser(A, `ed-${sfx}@a.test`, "editor");
  await mkUser(A, `per-${sfx}@a.test`, "journalist");
  await mkUser(B, `edb-${sfx}@b.test`, "editor");
  caseA = (await withTenant(appPool, A, (c) => c.query("INSERT INTO case_files (tenant_id,title) VALUES ($1,'CA') RETURNING id", [A]))).rows[0].id;
  caseB = (await withTenant(appPool, B, (c) => c.query("INSERT INTO case_files (tenant_id,title) VALUES ($1,'CB') RETURNING id", [B]))).rows[0].id;
  ed = await login(`ed-${sfx}@a.test`, `fa-${sfx}`);
  per = await login(`per-${sfx}@a.test`, `fa-${sfx}`);
  edB = await login(`edb-${sfx}@b.test`, `fb-${sfx}`);
  artB = (await call("POST", `/case-files/${caseB}/articles`, edB, { title: "Nota B", body: "Cuerpo B" })).json().id;
});
afterAll(async () => { await admin.end(); await appPool.end(); });

describe("Fase 3: artículos y decisión editorial", () => {
  it("un periodista crea un artículo con versión 1", async () => {
    const r = await call("POST", `/case-files/${caseA}/articles`, per, { title: "Nota A", body: "Borrador 1" });
    expect(r.statusCode).toBe(201);
    artId = r.json().id;
    expect(r.json().status).toBe("DRAFT");
  });
  it("no se puede decidir mientras sea borrador (409)", async () => {
    expect((await call("POST", `/articles/${artId}/decision`, ed, { decision: "APPROVED" })).statusCode).toBe(409);
  });
  it("un periodista no puede aprobar (403)", async () => {
    await call("POST", `/articles/${artId}/submit`, per);
    expect((await call("POST", `/articles/${artId}/decision`, per, { decision: "APPROVED" })).statusCode).toBe(403);
  });
  it("el editor aprueba y la decisión queda ligada a su persona y a la versión", async () => {
    const r = await call("POST", `/articles/${artId}/decision`, ed, { decision: "APPROVED", note: "ok" });
    expect(r.statusCode).toBe(200);
    expect(r.json().status).toBe("APPROVED");
    const d = (await call("GET", `/articles/${artId}`, ed)).json().decisions[0];
    expect(d.decision).toBe("APPROVED");
    expect(d.decided_by).toBeTruthy();
    expect(d.version).toBe(1);
  });
  it("una versión nueva invalida la aprobación previa", async () => {
    const r = await call("POST", `/articles/${artId}/versions`, per, { body: "Borrador 2 con cambios" });
    expect(r.statusCode).toBe(201);
    expect(r.json().aprobacion_invalidada).toBe(true);
    const a = (await call("GET", `/articles/${artId}`, ed)).json();
    expect(a.status).toBe("DRAFT");
    expect(a.current_version).toBe(2);
    expect(a.versions).toHaveLength(2);
  });
  it("un editor de otro tenant no ve ni decide sobre el artículo (404)", async () => {
    expect((await call("GET", `/articles/${artId}`, edB)).statusCode).toBe(404);
    expect((await call("POST", `/articles/${artB}/submit`, ed)).statusCode).toBe(404);
  });
  it("las versiones son inmutables en base de datos", async () => {
    await expect(admin.query("UPDATE article_versions SET body='x' WHERE article_id=$1", [artId])).rejects.toThrow(/inmutable/);
    await expect(admin.query("DELETE FROM article_versions WHERE article_id=$1", [artId])).rejects.toThrow(/inmutable/);
  });
});
