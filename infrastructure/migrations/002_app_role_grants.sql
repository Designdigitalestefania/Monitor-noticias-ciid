DO $$
BEGIN
  IF EXISTS (SELECT FROM pg_roles WHERE rolname = 'ciid_app') THEN
    GRANT USAGE ON SCHEMA public TO ciid_app;
    GRANT SELECT ON tenants, users, tenant_memberships TO ciid_app;
    GRANT SELECT, INSERT, UPDATE ON case_files TO ciid_app;
    GRANT SELECT, INSERT ON materials, audit_logs TO ciid_app;
    GRANT USAGE ON SEQUENCE audit_logs_id_seq TO ciid_app;
  END IF;
END $$;
