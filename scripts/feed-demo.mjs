import { createServer } from "node:http";
const items = [1, 2, 3].map((n) => `<item><title>[PRUEBA] Nota de ejemplo ${n}</title><link>http://127.0.0.1:8099/nota/${n}</link><guid>demo-${n}</guid><pubDate>Wed, 09 Dec 2026 10:0${n}:00 GMT</pubDate><description>Contenido de prueba ${n}. No es una noticia real.</description></item>`).join("");
const xml = `<?xml version="1.0"?><rss version="2.0"><channel><title>Fuente de prueba</title>${items}</channel></rss>`;
createServer((req, res) => { res.setHeader("content-type", "application/rss+xml"); res.end(xml); })
  .listen(8099, "127.0.0.1", () => console.log("Feed de prueba en http://127.0.0.1:8099/feed.xml"));
