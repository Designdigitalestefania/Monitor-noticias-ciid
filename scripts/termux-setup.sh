#!/data/data/com.termux/files/usr/bin/bash
# MONITOR CIID 2.0 — instalación completa en Termux (idempotente: se puede repetir sin perder datos)
# Opcional: CIID_RESET_DB=1 borra y recrea la base de datos.
set -e
APP="$(cd "$(dirname "$0")/.." && pwd)"
PGDATA="$PREFIX/var/lib/postgresql"
LOG="$HOME/ciid-install.log"
exec > >(tee -a "$LOG") 2>&1
echo "=== MONITOR CIID 2.0 · instalación $(date) ==="

command -v pkg >/dev/null || { echo "Esto solo funciona dentro de Termux."; exit 1; }
termux-wake-lock 2>/dev/null || true      # evita que Android duerma Termux durante la instalación

echo "==> [1/7] Actualizando Termux e instalando paquetes"
export DEBIAN_FRONTEND=noninteractive
pkg update -y -o Dpkg::Options::="--force-confold" || true
pkg install -y -o Dpkg::Options::="--force-confold" nodejs-lts postgresql git curl openssl

echo "==> [2/7] Preparando PostgreSQL"
[ -d "$PGDATA" ] || initdb "$PGDATA"
if ! pg_ctl -D "$PGDATA" status >/dev/null 2>&1; then
  pg_ctl -D "$PGDATA" -l "$HOME/postgres.log" start
fi
for i in $(seq 1 30); do pg_isready -q -h 127.0.0.1 && break; sleep 1; done
pg_isready -q -h 127.0.0.1 || { echo "ERROR: PostgreSQL no arrancó. Mira ~/postgres.log"; exit 1; }

echo "==> [3/7] Base de datos y rol de aplicación (sin superusuario)"
if [ "$CIID_RESET_DB" = "1" ]; then
  echo "    Reiniciando base desde cero"
  dropdb --if-exists monitor_ciid
fi
createdb monitor_ciid 2>/dev/null || echo "    (la base monitor_ciid ya existe)"
psql -d monitor_ciid -v ON_ERROR_STOP=1 <<'SQL'
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'ciid_app') THEN
    CREATE ROLE ciid_app LOGIN PASSWORD 'ciid_app_dev' NOSUPERUSER NOBYPASSRLS;
  END IF;
END $$;
SQL

echo "==> [4/7] Configuración (.env)"
cd "$APP"
if [ ! -f .env ]; then
  SECRET="$(head -c 64 /dev/urandom | base64 | tr -dc 'A-Za-z0-9' | head -c 48)"
  cat > .env <<ENV
NODE_ENV=development
PORT=3000
DATABASE_URL=postgres://ciid_app:ciid_app_dev@127.0.0.1:5432/monitor_ciid
ADMIN_DATABASE_URL=postgres://$(whoami)@127.0.0.1:5432/monitor_ciid
JWT_SECRET=${SECRET}
STORAGE_DIR=${APP}/storage
ENV
  chmod 600 .env
else
  echo "    .env ya existe: se conserva"
fi

echo "==> [5/7] Dependencias y compilación"
npm install --no-audit --no-fund
npm run build

echo "==> [6/7] Migraciones y datos de ejemplo"
npm run migrate
npm run seed

echo "==> [7/7] Comando 'ciid' y pruebas"
cp "$APP/scripts/ciid" "$PREFIX/bin/ciid"
chmod +x "$PREFIX/bin/ciid"
FALLO=0
npm test || FALLO=1

termux-wake-unlock 2>/dev/null || true
echo ""
if [ "$FALLO" = "0" ]; then
  echo "✔ INSTALACIÓN COMPLETA · todas las pruebas pasaron"
else
  echo "⚠ Instalado, pero alguna prueba falló. Envíame la salida de: ciid test"
fi
cat <<'AYUDA'

Comandos (desde cualquier carpeta):
  ciid start     Arranca PostgreSQL y la API (puerto 3000)
  ciid status    Estado de la base y la API
  ciid demo      Prueba de recepción con una fuente local de ejemplo
  ciid feed ...  Gestionar fuentes:  ciid feed add monitor-noticias "Nombre" "https://RSS"
                                      ciid feed run monitor-noticias
  ciid test      Corre las pruebas
  ciid backup    Respaldo (código + base de datos) en Descargas
  ciid stop      Detiene la API y PostgreSQL
Registro de instalación: ~/ciid-install.log
AYUDA
