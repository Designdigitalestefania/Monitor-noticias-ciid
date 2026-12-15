-- Sin tenant activo, las políticas devuelven 0 filas (en vez de error de UUID vacío)
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['case_files','materials','audit_logs','sources'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS tenant_isolation ON %I', t);
    EXECUTE format('CREATE POLICY tenant_isolation ON %I USING (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid) WITH CHECK (tenant_id = NULLIF(current_setting(''app.tenant_id'', true), '''')::uuid)', t);
  END LOOP;
END $$;
