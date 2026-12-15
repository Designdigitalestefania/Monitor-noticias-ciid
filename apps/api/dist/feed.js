import { loadEnv, required } from "./env.js";
import { createPool, withTenant } from "./db.js";
import { ingestSource } from "./ingest.js";
loadEnv();
const pool = createPool(required("DATABASE_URL"));
const [cmd, slug, ...rest] = process.argv.slice(2);
const usage = () => {
    console.log('Uso:\n  node dist/feed.js add <tenant> "<nombre>" <url-rss>\n  node dist/feed.js list <tenant>\n  node dist/feed.js run <tenant>');
    process.exit(1);
};
if (!cmd || !slug)
    usage();
const t = await pool.query("SELECT id FROM tenants WHERE slug = $1", [slug]);
if (!t.rowCount) {
    console.error(`Tenant no encontrado: ${slug}`);
    process.exit(1);
}
const tenantId = t.rows[0].id;
if (cmd === "add") {
    const [name, url] = rest;
    if (!name || !url)
        usage();
    await withTenant(pool, tenantId, (c) => c.query("INSERT INTO sources (tenant_id,name,url) VALUES ($1,$2,$3) ON CONFLICT (tenant_id,url) DO NOTHING", [tenantId, name, url]));
    console.log(`Fuente registrada: ${name}`);
}
else if (cmd === "list") {
    const r = await withTenant(pool, tenantId, (c) => c.query("SELECT name, url, active, last_status, last_checked_at, last_error FROM sources ORDER BY name"));
    console.table(r.rows);
}
else if (cmd === "run") {
    const srcs = (await withTenant(pool, tenantId, (c) => c.query("SELECT id, name, url FROM sources WHERE active ORDER BY name"))).rows;
    if (!srcs.length) {
        console.log("No hay fuentes activas. Agrega una con: add");
    }
    let fallas = 0;
    for (const s of srcs) {
        const r = await ingestSource(pool, tenantId, s);
        if (r.status === "error") {
            fallas++;
            console.log(`✗ ${r.source}: FALLA — ${r.error} (NO significa "sin novedades")`);
        }
        else
            console.log(`✓ ${r.source}: ${r.nuevos} nuevos, ${r.duplicados} ya existentes`);
    }
    await pool.end();
    process.exit(fallas ? 2 : 0);
}
else
    usage();
await pool.end();
