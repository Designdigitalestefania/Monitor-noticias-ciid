import { createHash } from "node:crypto";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { XMLParser } from "fast-xml-parser";
import type pg from "pg";
import { withTenant } from "./db.js";

export interface FeedItem { guid: string; title: string; link: string; pubDate: string; description: string }

const parser = new XMLParser({ ignoreAttributes: false, attributeNamePrefix: "@_", textNodeName: "#text" });
const arr = <T>(x: T | T[] | undefined): T[] => (x === undefined ? [] : Array.isArray(x) ? x : [x]);
const txt = (v: any): string => (v == null ? "" : typeof v === "object" ? String(v["#text"] ?? "") : String(v)).trim();

/** Lee RSS 2.0 y Atom. No inventa campos: lo que falta queda vacío. */
export function parseFeed(xml: string): FeedItem[] {
  const doc = parser.parse(xml);
  const rss = arr<any>(doc?.rss?.channel?.item);
  if (rss.length) {
    return rss.map((i) => ({
      guid: txt(i.guid) || txt(i.link), title: txt(i.title), link: txt(i.link),
      pubDate: txt(i.pubDate), description: txt(i.description),
    }));
  }
  return arr<any>(doc?.feed?.entry).map((e) => {
    const link = arr<any>(e.link)[0]?.["@_href"] ?? "";
    return {
      guid: txt(e.id) || link, title: txt(e.title), link,
      pubDate: txt(e.published) || txt(e.updated), description: txt(e.summary) || txt(e.content),
    };
  });
}

/** Contenido canónico del original + su huella SHA-256 (la huella es de estos bytes exactos). */
export function canonicalOriginal(item: FeedItem): { body: string; sha256: string } {
  const body = JSON.stringify(item);
  return { body, sha256: createHash("sha256").update(body).digest("hex") };
}

const storageRoot = () =>
  process.env.STORAGE_DIR ?? resolve(dirname(fileURLToPath(import.meta.url)), "../../../storage");

export interface SourceRow { id: string; name: string; url: string }
export interface IngestResult { source: string; status: "ok" | "error"; nuevos: number; duplicados: number; error?: string }

export async function ingestSource(pool: pg.Pool, tenantId: string, src: SourceRow): Promise<IngestResult> {
  let items: FeedItem[];
  try {
    const res = await fetch(src.url, {
      headers: { "user-agent": "MonitorCIID/2.0 (+monitornoticias.mx)" },
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    items = parseFeed(await res.text());
  } catch (e: any) {
    // Una fuente que no se pudo consultar es una FALLA, nunca "sin novedades".
    await withTenant(pool, tenantId, (c) =>
      c.query("UPDATE sources SET last_checked_at=now(), last_status='error', last_error=$2 WHERE id=$1", [src.id, String(e?.message ?? e)]));
    return { source: src.name, status: "error", nuevos: 0, duplicados: 0, error: String(e?.message ?? e) };
  }

  let nuevos = 0, duplicados = 0;
  for (const item of items) {
    const { body, sha256 } = canonicalOriginal(item);
    const created = await withTenant(pool, tenantId, async (c) => {
      const dup = await c.query("SELECT 1 FROM materials WHERE sha256 = $1", [sha256]);
      if (dup.rowCount) return false;
      const dir = resolve(storageRoot(), tenantId);
      mkdirSync(dir, { recursive: true });
      const key = resolve(dir, `${sha256}.json`);
      writeFileSync(key, body, { flag: "w" });           // el original no se modifica después
      const cf = await c.query(
        "INSERT INTO case_files (tenant_id, title) VALUES ($1,$2) RETURNING id",
        [tenantId, item.title || "(sin título)"]);
      const m = await c.query(
        `INSERT INTO materials (tenant_id, case_file_id, storage_key, sha256, source_id, original_url)
         VALUES ($1,$2,$3,$4,$5,$6) ON CONFLICT (tenant_id, sha256) DO NOTHING RETURNING id`,
        [tenantId, cf.rows[0].id, key, sha256, src.id, item.link || null]);
      if (!m.rowCount) return false;
      await c.query(
        "INSERT INTO audit_logs (tenant_id, action, entity, entity_id, detail) VALUES ($1,'ingest','material',$2,$3)",
        [tenantId, m.rows[0].id, JSON.stringify({ source: src.name, sha256 })]);
      return true;
    });
    created ? nuevos++ : duplicados++;
  }
  await withTenant(pool, tenantId, (c) =>
    c.query("UPDATE sources SET last_checked_at=now(), last_status='ok', last_error=NULL WHERE id=$1", [src.id]));
  return { source: src.name, status: "ok", nuevos, duplicados };
}
