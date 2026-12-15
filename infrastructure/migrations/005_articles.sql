-- Fase 3: artículos, versiones inmutables y decisiones editoriales
BEGIN;

CREATE TABLE articles (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id       uuid NOT NULL REFERENCES tenants(id),
  case_file_id    uuid NOT NULL,
  title           text NOT NULL,
  status          text NOT NULL DEFAULT 'DRAFT'
                  CHECK (status IN ('DRAFT','IN_REVIEW','CHANGES_REQUESTED','APPROVED','REJECTED')),
  current_version int  NOT NULL DEFAULT 1,
  created_by      uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (case_file_id, tenant_id) REFERENCES case_files(id, tenant_id)
);

CREATE TABLE article_versions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id),
  article_id uuid NOT NULL,
  version    int  NOT NULL,
  body       text NOT NULL,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (article_id, version),
  UNIQUE (id, tenant_id),
  FOREIGN KEY (article_id, tenant_id) REFERENCES articles(id, tenant_id)
);

-- Las versiones no se modifican ni se borran: el historial editorial es permanente
CREATE FUNCTION article_versions_immutable() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN RAISE EXCEPTION 'article_versions es inmutable'; END $$;
CREATE TRIGGER trg_article_versions_immutable BEFORE UPDATE OR DELETE ON article_versions
  FOR EACH ROW EXECUTE FUNCTION article_versions_immutable();

CREATE TABLE editorial_decisions (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  tenant_id  uuid NOT NULL REFERENCES tenants(id),
  article_id uuid NOT NULL,
  version_id uuid NOT NULL,
  decision   text NOT NULL CHECK (decision IN ('APPROVED','CHANGES','REJECTED')),
  decided_by uuid NOT NULL REFERENCES users(id),   -- toda decisión editorial tiene una persona responsable
  note       text,
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (article_id, tenant_id) REFERENCES articles(id, tenant_id),
  FOREIGN KEY (version_id, tenant_id) REFERENCES article_versions(id, tenant_id)
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['articles','article_versions','editorial_decisions'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
  END LOOP;
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ciid_app') THEN
    GRANT SELECT, INSERT, UPDATE ON articles TO ciid_app;
    GRANT SELECT, INSERT ON article_versions, editorial_decisions TO ciid_app;
  END IF;
END $$;

COMMIT;
