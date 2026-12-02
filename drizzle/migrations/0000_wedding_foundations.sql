CREATE TABLE public.user_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role text NOT NULL DEFAULT 'admin' CHECK (role = 'admin'), admin_slot smallint NOT NULL CHECK (admin_slot IN (1,2)),
 UNIQUE(user_id), UNIQUE(admin_slot)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY own_role ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE FUNCTION public.wedding_is_admin() RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT coalesce(auth.jwt()->>'aal' = 'aal2', false) AND EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = auth.uid() AND role = 'admin');
$$;
REVOKE ALL ON FUNCTION public.wedding_is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wedding_is_admin() TO authenticated, service_role;
CREATE TABLE public.invitation_groups (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), display_name text NOT NULL,
 preferred_language text NOT NULL DEFAULT 'fr' CHECK (preferred_language IN ('fr','en','ar','ar-Latn')),
 plus_one_slots integer NOT NULL DEFAULT 0 CHECK (plus_one_slots >= 0), created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.invitation_groups TO authenticated;
GRANT ALL ON public.invitation_groups TO service_role;
ALTER TABLE public.invitation_groups ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.invitation_recipients (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES public.invitation_groups(id) ON DELETE CASCADE,
 user_id uuid UNIQUE, recipient_slot smallint NOT NULL CHECK (recipient_slot IN (1,2)), name text NOT NULL,
 sign_in_email text NOT NULL UNIQUE, preferred_language text NOT NULL DEFAULT 'fr' CHECK (preferred_language IN ('fr','en','ar','ar-Latn')),
 token_hash text UNIQUE CHECK (token_hash IS NULL OR token_hash ~ '^[a-f0-9]{64}$'),
 revoked_at timestamptz, access_valid_after timestamptz NOT NULL DEFAULT now(), created_at timestamptz NOT NULL DEFAULT now(), UNIQUE(group_id,recipient_slot)
);
GRANT SELECT ON public.invitation_recipients TO authenticated;
GRANT ALL ON public.invitation_recipients TO service_role;
ALTER TABLE public.invitation_recipients ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION public.wedding_can_access_group(target_group uuid) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = '' AS $$
 SELECT public.wedding_is_admin() OR EXISTS (
 SELECT 1 FROM public.invitation_recipients r WHERE r.group_id = target_group AND r.user_id = auth.uid() AND r.revoked_at IS NULL
 AND to_timestamp(coalesce((auth.jwt()->>'iat')::double precision, 0)) >= r.access_valid_after
 );
$$;
REVOKE ALL ON FUNCTION public.wedding_can_access_group(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wedding_can_access_group(uuid) TO authenticated, service_role;
CREATE POLICY group_read ON public.invitation_groups FOR SELECT TO authenticated USING (public.wedding_can_access_group(id));
CREATE POLICY recipient_read ON public.invitation_recipients FOR SELECT TO authenticated USING (public.wedding_is_admin() OR (user_id = auth.uid() AND public.wedding_can_access_group(group_id)));
CREATE TABLE public.wedding_guests (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), group_id uuid NOT NULL REFERENCES public.invitation_groups(id) ON DELETE CASCADE,
 name text NOT NULL, is_plus_one boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.wedding_guests TO authenticated;
GRANT ALL ON public.wedding_guests TO service_role;
ALTER TABLE public.wedding_guests ENABLE ROW LEVEL SECURITY;
CREATE POLICY guest_read ON public.wedding_guests FOR SELECT TO authenticated USING (public.wedding_can_access_group(group_id));
CREATE TABLE public.wedding_events (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name jsonb NOT NULL, starts_at timestamptz, time_zone text,
 venue jsonb NOT NULL DEFAULT '{}', published boolean NOT NULL DEFAULT false
);
GRANT SELECT ON public.wedding_events TO authenticated;
GRANT ALL ON public.wedding_events TO service_role;
ALTER TABLE public.wedding_events ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.event_eligibility (
 guest_id uuid NOT NULL REFERENCES public.wedding_guests(id) ON DELETE CASCADE,
 event_id uuid NOT NULL REFERENCES public.wedding_events(id) ON DELETE CASCADE, PRIMARY KEY(guest_id,event_id)
);
GRANT SELECT ON public.event_eligibility TO authenticated;
GRANT ALL ON public.event_eligibility TO service_role;
ALTER TABLE public.event_eligibility ENABLE ROW LEVEL SECURITY;
CREATE POLICY eligibility_read ON public.event_eligibility FOR SELECT TO authenticated USING (EXISTS(SELECT 1 FROM public.wedding_guests g WHERE g.id = guest_id AND public.wedding_can_access_group(g.group_id)));
CREATE POLICY event_read ON public.wedding_events FOR SELECT TO authenticated USING (public.wedding_is_admin() OR (published AND EXISTS (SELECT 1 FROM public.event_eligibility e WHERE e.event_id = id)));
CREATE TABLE public.wedding_settings (
 id boolean PRIMARY KEY DEFAULT true CHECK (id), values jsonb NOT NULL DEFAULT '{}'
);
GRANT SELECT ON public.wedding_settings TO authenticated;
GRANT ALL ON public.wedding_settings TO service_role;
ALTER TABLE public.wedding_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY settings_admin_read ON public.wedding_settings FOR SELECT TO authenticated USING (public.wedding_is_admin());
CREATE POLICY private_stationery_admin_read ON storage.objects FOR SELECT TO authenticated USING (bucket_id = 'wedding-private' AND public.wedding_is_admin());
INSERT INTO public.invitation_groups(id,display_name) VALUES ('10000000-0000-4000-8000-000000000001','Famille Exemple — fictive');
INSERT INTO public.invitation_recipients(group_id,recipient_slot,name,sign_in_email) VALUES
 ('10000000-0000-4000-8000-000000000001',1,'Camille Exemple','camille@example.invalid'),
 ('10000000-0000-4000-8000-000000000001',2,'Alex Exemple','alex@example.invalid');
INSERT INTO public.wedding_guests(id,group_id,name) VALUES
 ('20000000-0000-4000-8000-000000000001','10000000-0000-4000-8000-000000000001','Camille Exemple'),
 ('20000000-0000-4000-8000-000000000002','10000000-0000-4000-8000-000000000001','Alex Exemple');
INSERT INTO public.wedding_events(id,name) VALUES ('30000000-0000-4000-8000-000000000001','{"fr":"Mariage — à compléter","en":"Wedding — to complete"}');
INSERT INTO public.event_eligibility(guest_id,event_id) VALUES
 ('20000000-0000-4000-8000-000000000001','30000000-0000-4000-8000-000000000001'),
 ('20000000-0000-4000-8000-000000000002','30000000-0000-4000-8000-000000000001');
INSERT INTO public.wedding_settings(values) VALUES ('{"live_sending":false,"whatsapp_enabled":false,"rsvp_editable_after_deadline":true,"song_required":false,"translations_are_drafts":true}');