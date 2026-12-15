import { loadEnv, required } from "./env.js";
import { createPool } from "./db.js";
import { buildApp } from "./app.js";

loadEnv();
const app = buildApp({ pool: createPool(required("DATABASE_URL")), jwtSecret: required("JWT_SECRET") });
const port = Number(process.env.PORT ?? 3000);
app.listen({ port, host: "0.0.0.0" }).then(() => console.log(`API escuchando en :${port}`));
