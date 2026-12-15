-- Fase 2: Monitor Feed — fuentes y trazabilidad de materiales recibidos
BEGIN;

CREATE TABLE sources (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants(id),
  name            text NOT NULL,
  url             text NOT NULL,
  kind            text NOT NULL DEFAULT 'rss' CHECK (kind IN ('rss')),
  active          boolean NOT NULL DEFAULT true,
  last_checked_at timestamptz,
  last_status     text CHECK (last_status IN ('ok','error')),
  last_error      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (tenant_id, url),
  UNIQUE (id, tenant_id)
);

ALTER TABLE materials
  ADD COLUMN source_id uuid,
  ADD COLUMN original_url text,
  ADD CONSTRAINT materials_source_fk FOREIGN KEY (source_id, tenant_id) REFERENCES sources(id, tenant_id),
  -- Deduplicación: el mismo contenido (hash) no entra dos veces al mismo tenant
  ADD CONSTRAINT materials_tenant_sha_unique UNIQUE (tenant_id, sha256);

ALTER TABLE sources ENABLE ROW LEVEL SECURITY;
ALTER TABLE sources FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON sources
  USING (tenant_id = current_setting('app.tenant_id', true)::uuid)
  WITH CHECK (tenant_id = current_setting('app.tenant_id', true)::uuid);

DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ciid_app') THEN
    GRANT SELECT, INSERT, UPDATE ON sources TO ciid_app;
  END IF;
END $$;

COMMIT;
