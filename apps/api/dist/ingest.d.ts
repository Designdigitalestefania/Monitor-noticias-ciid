import type pg from "pg";
export interface FeedItem {
    guid: string;
    title: string;
    link: string;
    pubDate: string;
    description: string;
}
/** Lee RSS 2.0 y Atom. No inventa campos: lo que falta queda vacío. */
export declare function parseFeed(xml: string): FeedItem[];
/** Contenido canónico del original + su huella SHA-256 (la huella es de estos bytes exactos). */
export declare function canonicalOriginal(item: FeedItem): {
    body: string;
    sha256: string;
};
export interface SourceRow {
    id: string;
    name: string;
    url: string;
}
export interface IngestResult {
    source: string;
    status: "ok" | "error";
    nuevos: number;
    duplicados: number;
    error?: string;
}
export declare function ingestSource(pool: pg.Pool, tenantId: string, src: SourceRow): Promise<IngestResult>;
