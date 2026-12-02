GRANT UPDATE ON public.wedding_events, public.wedding_settings TO authenticated;
CREATE POLICY admin_event_update ON public.wedding_events FOR UPDATE TO authenticated USING (public.wedding_is_admin()) WITH CHECK (public.wedding_is_admin());
CREATE POLICY admin_settings_update ON public.wedding_settings FOR UPDATE TO authenticated USING (public.wedding_is_admin()) WITH CHECK (public.wedding_is_admin());
CREATE TABLE public.wedding_audit_log (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), actor_user_id uuid, recorded_at timestamptz NOT NULL DEFAULT now(), record_type text NOT NULL, record_id text NOT NULL, old_value jsonb, new_value jsonb
);
GRANT SELECT ON public.wedding_audit_log TO authenticated;
GRANT ALL ON public.wedding_audit_log TO service_role;
ALTER TABLE public.wedding_audit_log ENABLE ROW LEVEL SECURITY;
CREATE POLICY audit_admin_read ON public.wedding_audit_log FOR SELECT TO authenticated USING (public.wedding_is_admin());
REVOKE ALL ON public.wedding_audit_log FROM anon;
REVOKE INSERT,UPDATE,DELETE,TRUNCATE,REFERENCES,TRIGGER ON public.wedding_audit_log FROM authenticated;
CREATE FUNCTION public.wedding_record_admin_change() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
 INSERT INTO public.wedding_audit_log(actor_user_id,record_type,record_id,old_value,new_value) VALUES(auth.uid(),TG_TABLE_NAME,NEW.id::text,to_jsonb(OLD),to_jsonb(NEW));
 RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION public.wedding_record_admin_change() FROM PUBLIC;
CREATE TRIGGER event_admin_audit AFTER UPDATE ON public.wedding_events FOR EACH ROW EXECUTE FUNCTION public.wedding_record_admin_change();
CREATE TRIGGER settings_admin_audit AFTER UPDATE ON public.wedding_settings FOR EACH ROW EXECUTE FUNCTION public.wedding_record_admin_change();