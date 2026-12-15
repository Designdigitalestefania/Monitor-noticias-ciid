import { describe, it, expect } from "vitest";
import { parseFeed, canonicalOriginal } from "../src/ingest.js";

const RSS = `<?xml version="1.0"?><rss version="2.0"><channel>
<item><title>Nota 1</title><link>https://x.mx/1</link><guid>g1</guid><pubDate>Mon, 07 Dec 2026 10:00:00 GMT</pubDate><description>Texto</description></item>
<item><title>Nota 2</title><link>https://x.mx/2</link></item></channel></rss>`;
const ATOM = `<feed xmlns="http://www.w3.org/2005/Atom"><entry><id>a1</id><title>Atom 1</title><link href="https://x.mx/a1"/><updated>2026-12-07T10:00:00Z</updated><summary>S</summary></entry></feed>`;

describe("parseFeed", () => {
  it("lee RSS sin inventar campos faltantes", () => {
    const items = parseFeed(RSS);
    expect(items).toHaveLength(2);
    expect(items[0]!.guid).toBe("g1");
    expect(items[1]!.pubDate).toBe("");
    expect(items[1]!.guid).toBe("https://x.mx/2");
  });
  it("lee Atom", () => {
    const [i] = parseFeed(ATOM);
    expect(i!.link).toBe("https://x.mx/a1");
  });
  it("un feed inválido no produce items", () => {
    expect(parseFeed("<html>no es feed</html>")).toHaveLength(0);
  });
});

describe("huella del original", () => {
  it("es estable: mismo contenido, misma huella (reintentos no duplican)", () => {
    const [i] = parseFeed(RSS);
    expect(canonicalOriginal(i!).sha256).toBe(canonicalOriginal(i!).sha256);
    expect(canonicalOriginal(i!).sha256).toHaveLength(64);
  });
});
