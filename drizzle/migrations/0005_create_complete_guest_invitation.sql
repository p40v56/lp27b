CREATE FUNCTION public.wedding_create_invitation(p_group uuid, p_group_name text, p_name text, p_email text, p_language text, p_companions text[], p_events uuid[], p_slots integer) RETURNS jsonb LANGUAGE plpgsql SECURITY INVOKER SET search_path='' AS $$
DECLARE gid uuid; rid uuid; guest uuid; access_slot smallint; person text;
BEGIN
 IF NOT public.wedding_is_admin() THEN RAISE EXCEPTION 'Accès administrateur et seconde vérification requis.'; END IF;
 IF length(trim(p_name)) NOT BETWEEN 1 AND 200 OR length(trim(p_email))>254 OR trim(p_email)!~'^[^[:space:]@]+@[^[:space:]@]+\.[^[:space:]@]+$' OR p_language NOT IN ('fr','en','ar','ar-Latn') OR p_slots NOT BETWEEN 0 AND 10 OR cardinality(p_companions)>20 THEN RAISE EXCEPTION 'Informations d’invitation invalides.'; END IF;
 IF EXISTS(SELECT 1 FROM public.invitation_recipients WHERE lower(sign_in_email)=lower(trim(p_email))) THEN RAISE EXCEPTION 'Cette adresse possède déjà un accès. Modifiez son destinataire existant.'; END IF;
 IF cardinality(p_events)=0 OR EXISTS(SELECT 1 FROM unnest(p_events) e WHERE NOT EXISTS(SELECT 1 FROM public.wedding_events v WHERE v.id=e)) THEN RAISE EXCEPTION 'Choisissez au moins un événement valide.'; END IF;
 IF p_group IS NULL THEN
  IF length(trim(p_group_name)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Nom du groupe requis.'; END IF;
  INSERT INTO public.invitation_groups(display_name,preferred_language,plus_one_slots) VALUES(trim(p_group_name),p_language,p_slots) RETURNING id INTO gid;
  INSERT INTO public.wedding_plus_ones(group_id,slot) SELECT gid,generate_series(1,p_slots);
 ELSE
  SELECT id INTO gid FROM public.invitation_groups WHERE id=p_group FOR UPDATE;
  IF gid IS NULL THEN RAISE EXCEPTION 'Groupe indisponible.'; END IF;
 END IF;
 SELECT s::smallint INTO access_slot FROM generate_series(1,2) s WHERE NOT EXISTS(SELECT 1 FROM public.invitation_recipients r WHERE r.group_id=gid AND r.recipient_slot=s) ORDER BY s LIMIT 1;
 IF access_slot IS NULL THEN RAISE EXCEPTION 'Ce groupe possède déjà deux destinataires.'; END IF;
 INSERT INTO public.invitation_recipients(group_id,name,sign_in_email,recipient_slot,preferred_language) VALUES(gid,trim(p_name),lower(trim(p_email)),access_slot,p_language) RETURNING id INTO rid;
 FOREACH person IN ARRAY array_prepend(p_name,p_companions) LOOP
  IF length(trim(person)) NOT BETWEEN 1 AND 200 THEN RAISE EXCEPTION 'Nom d’invité invalide.'; END IF;
  SELECT id INTO guest FROM public.wedding_guests WHERE group_id=gid AND lower(trim(name))=lower(trim(person)) AND NOT is_plus_one LIMIT 1;
  IF guest IS NULL THEN INSERT INTO public.wedding_guests(group_id,name) VALUES(gid,trim(person)) RETURNING id INTO guest; END IF;
  INSERT INTO public.event_eligibility(guest_id,event_id) SELECT guest,e FROM (SELECT DISTINCT unnest(p_events) e) events ON CONFLICT DO NOTHING;
 END LOOP;
 RETURN jsonb_build_object('groupId',gid,'recipientId',rid);
END $$;
REVOKE ALL ON FUNCTION public.wedding_create_invitation(uuid,text,text,text,text,text[],uuid[],integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.wedding_create_invitation(uuid,text,text,text,text,text[],uuid[],integer) TO authenticated;