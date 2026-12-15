import { readdirSync, readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv, required } from "./env.js";
import { createPool } from "./db.js";
loadEnv();
const dir = resolve(dirname(fileURLToPath(import.meta.url)), "../../../infrastructure/migrations");
const pool = createPool(required("ADMIN_DATABASE_URL"));
await pool.query("CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())");
const done = new Set((await pool.query("SELECT name FROM schema_migrations")).rows.map((r) => r.name));
for (const f of readdirSync(dir).filter((x) => x.endsWith(".sql")).sort()) {
    if (done.has(f)) {
        console.log(`= ${f} (ya aplicada)`);
        continue;
    }
    await pool.query(readFileSync(resolve(dir, f), "utf8"));
    await pool.query("INSERT INTO schema_migrations (name) VALUES ($1)", [f]);
    console.log(`+ ${f}`);
}
await pool.end();
