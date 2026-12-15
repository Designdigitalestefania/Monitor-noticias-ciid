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
let editorToken = "", journalistToken = "";

async function mkTenant(slug: string) {
  const r = await admin.query("INSERT INTO tenants (slug,name) VALUES ($1,$1) RETURNING id", [slug]);
  return r.rows[0].id as string;
}
async function mkUser(tenantId: string, email: string, role: string) {
  const u = await admin.query("INSERT INTO users (email,password_hash) VALUES ($1,$2) RETURNING id", [email, await bcrypt.hash(PASS, 4)]);
  await admin.query("INSERT INTO tenant_memberships (tenant_id,user_id,role) VALUES ($1,$2,$3)", [tenantId, u.rows[0].id, role]);
}
async function login(email: string, slug: string) {
  const r = await app.inject({ method: "POST", url: "/auth/login", payload: { email, password: PASS, tenantSlug: slug } });
  return r.json().token as string;
}

beforeAll(async () => {
  A = await mkTenant(`a-${sfx}`);
  B = await mkTenant(`b-${sfx}`);
  await mkUser(A, `editor-${sfx}@a.test`, "editor");
  await mkUser(A, `per-${sfx}@a.test`, "journalist");
  caseA = (await withTenant(appPool, A, (c) => c.query("INSERT INTO case_files (tenant_id,title) VALUES ($1,'A1') RETURNING id", [A]))).rows[0].id;
  caseB = (await withTenant(appPool, B, (c) => c.query("INSERT INTO case_files (tenant_id,title) VALUES ($1,'B1') RETURNING id", [B]))).rows[0].id;
  editorToken = await login(`editor-${sfx}@a.test`, `a-${sfx}`);
  journalistToken = await login(`per-${sfx}@a.test`, `a-${sfx}`);
});
afterAll(async () => { await admin.end(); await appPool.end(); });

describe("aislamiento en base de datos (RLS)", () => {
  it("el tenant A solo ve sus expedientes", async () => {
    const rows = (await withTenant(appPool, A, (c) => c.query("SELECT id FROM case_files"))).rows.map((r) => r.id);
    expect(rows).toContain(caseA);
    expect(rows).not.toContain(caseB);
  });
  it("sin tenant activo no se devuelve ninguna fila", async () => {
    const r = await appPool.query("SELECT id FROM case_files");
    expect(r.rowCount).toBe(0);
  });
  it("un material de A no puede ligarse a un expediente de B (FK compuesta)", async () => {
    await expect(
      withTenant(appPool, A, (c) =>
        c.query("INSERT INTO materials (tenant_id,case_file_id,storage_key,sha256) VALUES ($1,$2,'k',repeat('a',64))", [A, caseB])),
    ).rejects.toThrow();
  });
  it("audit_logs no admite UPDATE ni DELETE (ni siquiera el administrador)", async () => {
    await withTenant(appPool, A, (c) => c.query("INSERT INTO audit_logs (tenant_id,action,entity) VALUES ($1,'x','y')", [A]));
    await expect(admin.query("UPDATE audit_logs SET action='z' WHERE tenant_id=$1", [A])).rejects.toThrow(/inmutable/);
    await expect(admin.query("DELETE FROM audit_logs WHERE tenant_id=$1", [A])).rejects.toThrow(/inmutable/);
  });
});

describe("API: tenant en servidor y facultad editorial", () => {
  it("sin token responde 401", async () => {
    expect((await app.inject({ method: "GET", url: "/case-files" })).statusCode).toBe(401);
  });
  it("el listado solo trae expedientes del tenant del token", async () => {
    const r = await app.inject({ method: "GET", url: "/case-files", headers: { authorization: `Bearer ${editorToken}` } });
    const ids = r.json().items.map((x: any) => x.id);
    expect(ids).toContain(caseA);
    expect(ids).not.toContain(caseB);
  });
  it("conocer el UUID de un expediente de otro tenant no da acceso (404)", async () => {
    const r = await app.inject({ method: "POST", url: `/case-files/${caseB}/transition`, headers: { authorization: `Bearer ${editorToken}` }, payload: { to: "NORMALIZING" } });
    expect(r.statusCode).toBe(404);
  });
  it("un periodista no puede aprobar ni publicar (403)", async () => {
    for (const to of ["APPROVED", "PUBLISHED"]) {
      const r = await app.inject({ method: "POST", url: `/case-files/${caseA}/transition`, headers: { authorization: `Bearer ${journalistToken}` }, payload: { to } });
      expect(r.statusCode).toBe(403);
    }
  });
  it("RECEIVED no puede saltar a PUBLISHED, ni siquiera para un editor (409)", async () => {
    const r = await app.inject({ method: "POST", url: `/case-files/${caseA}/transition`, headers: { authorization: `Bearer ${editorToken}` }, payload: { to: "PUBLISHED" } });
    expect(r.statusCode).toBe(409);
  });
  it("una transición válida queda en la auditoría", async () => {
    const r = await app.inject({ method: "POST", url: `/case-files/${caseA}/transition`, headers: { authorization: `Bearer ${editorToken}` }, payload: { to: "NORMALIZING" } });
    expect(r.statusCode).toBe(200);
    const a = await admin.query("SELECT 1 FROM audit_logs WHERE tenant_id=$1 AND action='transition' AND entity_id=$2", [A, caseA]);
    expect(a.rowCount).toBe(1);
  });
});
