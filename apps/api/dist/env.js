import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
// Carga ../../.env (raíz del repo) sin dependencias. No pisa variables ya definidas.
export function loadEnv() {
    const here = dirname(fileURLToPath(import.meta.url));
    for (const rel of ["../../../.env"]) {
        try {
            const txt = readFileSync(resolve(here, rel), "utf8");
            for (const line of txt.split("\n")) {
                const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
                if (m && m[1] && process.env[m[1]] === undefined)
                    process.env[m[1]] = m[2] ?? "";
            }
        }
        catch { /* sin .env: se usan variables del entorno */ }
    }
}
export function required(name) {
    const v = process.env[name];
    if (!v)
        throw new Error(`Falta la variable de entorno ${name}`);
    return v;
}
