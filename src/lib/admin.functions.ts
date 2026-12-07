import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { adminCodeSender, mayReadAdminData } from "@/lib/admin-policy";
import { allRows } from "@/lib/sending";

export const adminIdentity = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data, error } = await context.supabase.from("user_roles").select("role,admin_slot").eq("user_id", context.userId).maybeSingle();
    if (error || !data || data.role !== "admin") throw new Error("Cet accès n’est pas administrateur.");
    return { slot: data.admin_slot, needsMfa: !mayReadAdminData(data.role, context.claims['aal']), email: typeof context.claims['email'] === "string" ? context.claims['email'] : "" };
  });

export const adminOverview = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data: allowed, error: roleError } = await context.supabase.rpc("wedding_is_admin");
    if (roleError || !allowed) throw new Error("Une seconde vérification est nécessaire.");
    const [groups, guests, events, settings, roles, audit, responses, slots] = await Promise.all([
      context.supabase.from("invitation_groups").select("*"),
      context.supabase.from("wedding_guests").select("*"),
      context.supabase.from("wedding_events").select("*"),
      context.supabase.from("wedding_settings").select("values").single(),
      // Only the current role is readable without using the privileged client.
      context.supabase.from("user_roles").select("admin_slot,role").eq("user_id", context.userId),
      context.supabase.from("wedding_audit_log").select("record_type,recorded_at,actor_user_id").order("recorded_at", { ascending: false }).limit(10),
      // For the headline figures: who answered, and the additional places granted.
      // Read page by page: a single call stops at a thousand answers without saying so.
      allRows((from, to) => context.supabase.from("wedding_responses").select("guest_id,event_id,attending").order("id").range(from, to)),
      context.supabase.from("wedding_plus_ones").select("state,guest_id"),
    ]);
    for (const result of [groups, guests, events, settings, roles, audit, slots]) if (result.error) throw new Error(result.error.message);
    return { groups: groups.data ?? [], guests: guests.data ?? [], events: events.data ?? [], settings: settings.data?.values ?? {}, roles: roles.data ?? [], audit: audit.data ?? [], responses, slots: slots.data ?? [], services: {
      resendConnected: Boolean(process.env['RESEND_API_KEY'] && process.env['LOVABLE_API_KEY']),
      spotifyConnected: Boolean(process.env['SPOTIFY_CLIENT_ID'] && process.env['SPOTIFY_CLIENT_SECRET']),
    } };
  });

export const saveAdminEvent = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ id: z.string().uuid(), name: z.string().trim().min(1).max(200), venue: z.string().trim().max(500), startsAt: z.string().datetime().nullable(), timeZone: z.string().min(1).max(80) }).parse(input))
  .handler(async ({ data, context }) => {
    const { data: allowed } = await context.supabase.rpc("wedding_is_admin");
    if (!allowed) throw new Error("Accès refusé.");
    try { new Intl.DateTimeFormat("fr", { timeZone: data.timeZone }); } catch { throw new Error("Fuseau horaire invalide."); }
    const { data: old, error: readError } = await context.supabase.from("wedding_events").select("name,venue").eq("id", data.id).single();
    if (readError) throw new Error(readError.message);
    const oldName = old.name && typeof old.name === "object" && !Array.isArray(old.name) ? old.name : {};
    const oldVenue = old.venue && typeof old.venue === "object" && !Array.isArray(old.venue) ? old.venue : {};
    const { error } = await context.supabase.from("wedding_events").update({ name: { ...oldName, fr: data.name }, venue: { ...oldVenue, fr: data.venue }, starts_at: data.startsAt, time_zone: data.timeZone }).eq("id", data.id);
    if (error) throw new Error(error.message);
    return { saved: true };
  });

// This public action sends only hosted Auth-generated codes to existing administrator accounts.
// Owner tests use Resend's restricted sender without claiming the wedding domain is verified.
// It never creates users, grants roles, or returns a code to the browser.
export const requestAdminCode = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => z.object({ email: z.string().email().max(254) }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: settings } = await supabaseAdmin.from("wedding_settings").select("values").single();
    const config = settings?.values && typeof settings.values === "object" && !Array.isArray(settings.values) ? settings.values : {};
    const sender = adminCodeSender(config, data.email);
    if (!sender) return { status: "setup_required" as const };
    const connectionKey = process.env['RESEND_API_KEY'];
    const gatewayKey = process.env['LOVABLE_API_KEY'];
    if (!connectionKey || !gatewayKey) return { status: "setup_required" as const };
    const { data: roles, error } = await supabaseAdmin.from("user_roles").select("user_id");
    if (error) throw new Error(error.message);
    let recipient: string | undefined;
    for (const role of roles ?? []) {
      const { data: account } = await supabaseAdmin.auth.admin.getUserById(role.user_id);
      if (account.user?.email?.toLowerCase() === data.email.toLowerCase()) recipient = account.user.email;
    }
    if (!recipient) return { status: "sent" as const };
    const { data: link, error: linkError } = await supabaseAdmin.auth.admin.generateLink({ type: "magiclink", email: recipient });
    if (linkError || !link.properties?.email_otp) throw new Error("Le code n’a pas pu être préparé.");
    const response = await fetch("https://connector-gateway.lovable.dev/resend/emails", {
      method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${gatewayKey}`, "X-Connection-Api-Key": connectionKey },
      body: JSON.stringify({ from: sender, to: [recipient], subject: "Votre code d’accès administrateur", text: `Votre code de connexion : ${link.properties.email_otp}. Ne le partagez pas. La seconde vérification restera obligatoire.` }),
    });
    if (!response.ok) {
      const body = await response.text();
      // The mail service's own answer stays in the server's log.
      console.error(`Resend [${response.status}]: ${body}`);
      throw new Error("Le code n’a pas pu être envoyé.");
    }
    return { status: "sent" as const };
  });