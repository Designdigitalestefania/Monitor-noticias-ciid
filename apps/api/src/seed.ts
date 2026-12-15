import bcrypt from "bcryptjs";
import { loadEnv, required } from "./env.js";
import { createPool, withTenant } from "./db.js";

// Solo para desarrollo. Contraseñas de ejemplo: cámbialas.
loadEnv();
const pool = createPool(required("ADMIN_DATABASE_URL"));
const hash = await bcrypt.hash("cambiar123", 10);

const t = await pool.query(
  "INSERT INTO tenants (slug, name) VALUES ('monitor-noticias','Monitor Noticias') ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id",
);
const tenantId = t.rows[0].id;

for (const [email, role] of [
  ["admin@monitor.local", "admin"],
  ["editor@monitor.local", "editor"],
  ["periodista@monitor.local", "journalist"],
  ["revisor@monitor.local", "reviewer"],
] as const) {
  const u = await pool.query(
    "INSERT INTO users (email, password_hash) VALUES ($1,$2) ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id",
    [email, hash],
  );
  await pool.query(
    "INSERT INTO tenant_memberships (tenant_id, user_id, role) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING",
    [tenantId, u.rows[0].id, role],
  );
}
await withTenant(pool, tenantId, (c) =>
  c.query("INSERT INTO case_files (tenant_id, title) VALUES ($1,'Expediente de ejemplo')", [tenantId]),
);
console.log("Seed listo. Tenant: monitor-noticias · usuarios *@monitor.local · contraseña: cambiar123");
await pool.end();
