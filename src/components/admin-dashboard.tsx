import { useState, type FormEvent } from "react";
import { useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Users, CalendarDays, Settings2, BookOpen, LayoutDashboard, Check, Clock3, Pause, Save, ShieldCheck, ClipboardList, PenLine, Armchair, Images, Mail, Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { adminOverview, saveAdminEvent } from "@/lib/admin.functions";
import { jsonText } from "@/lib/admin-policy";
import { AdminWeddingSuite } from "@/components/admin-wedding-suite";

export function AdminDashboard({email}:{email:string}) {
  const fetchOverview = useServerFn(adminOverview);
  const saveEvent = useServerFn(saveAdminEvent);
  const cache = useQueryClient();
  const {data} = useSuspenseQuery({queryKey:["admin-overview"],queryFn:()=>fetchOverview()});
  const [tab,setTab] = useState("overview");
  const [search,setSearch] = useState("");
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const firstEvent = data.events[0];
  const services = [
    {name:"Lovable Cloud",detail:"Comptes et informations privées",state:"Prêt",ready:true},
    {name:"Stockage des photos",detail:"Espace privé · publication après approbation",state:"Espace créé",ready:true},
    {name:"Resend",detail:data.services.resendConnected ? "Connecté · domaine d’expédition à valider" : "Connexion nécessaire",state:data.services.resendConnected ? "À finaliser" : "À connecter",ready:false},
    {name:"Spotify",detail:data.services.spotifyConnected ? "Identifiants présents · catalogue à vérifier" : "Application et identifiants nécessaires · saisie manuelle prévue",state:"À finaliser",ready:false},
    {name:"WhatsApp",detail:"Mise en place suspendue à votre demande",state:"En pause",ready:false},
    {name:"Sauvegardes",detail:"Sauvegarde quotidienne des données et photos · restauration à vérifier",state:"À vérifier",ready:false},
  ];
  async function submitEvent(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();if(!firstEvent)return;setBusy(true);setMessage("");
    const form = new FormData(event.currentTarget);
    const starts = String(form.get("starts") ?? "").trim();
    try {
      await saveEvent({data:{id:firstEvent.id,name:String(form.get("name")),venue:String(form.get("venue")),startsAt:starts ? new Date(starts).toISOString() : null,timeZone:String(form.get("zone"))}});
      await cache.invalidateQueries({queryKey:["admin-overview"]});setMessage("Événement enregistré. Il reste non publié.");
    } catch(error) {setMessage(error instanceof Error ? error.message : "L’enregistrement a échoué.");}finally{setBusy(false);}
  }
  const filtered = data.guests.filter(g=>g.name.toLocaleLowerCase().includes(search.toLocaleLowerCase()));
  return <div className="mx-auto max-w-6xl py-8 sm:py-12">
    <div className="mb-8 flex flex-wrap items-start justify-between gap-5">
      <div><p className="text-xs uppercase text-muted-foreground">Votre espace privé</p><h1 className="mt-2 font-display text-4xl sm:text-5xl">Le carnet du mariage</h1><p className="mt-3 text-sm text-muted-foreground">{email}</p></div>
      <span className="inline-flex items-center gap-2 text-xs text-primary"><ShieldCheck className="size-4" />Accès vérifié</span>
    </div>
    <nav className="mb-10 flex flex-wrap gap-1 border-y py-3" aria-label="Administration">
      {[{id:"overview",name:"Vue d’ensemble",icon:LayoutDashboard},{id:"groups",name:"Invités",icon:Users},{id:"replies",name:"Réponses",icon:ClipboardList},{id:"event",name:"Événement",icon:CalendarDays},{id:"messages",name:"Messages",icon:Mail},{id:"content",name:"Contenu",icon:PenLine},{id:"seating",name:"Placement",icon:Armchair},{id:"photos",name:"Photos",icon:Images},{id:"exports",name:"Exports",icon:Download},{id:"services",name:"Services",icon:Settings2},{id:"audit",name:"Journal",icon:BookOpen}].map(item=><Button key={item.id} variant={tab===item.id?"secondary":"ghost"} aria-pressed={tab===item.id} className="min-h-11" onClick={()=>{setTab(item.id);setMessage("");}}><item.icon />{item.name}</Button>)}
    </nav>
    {tab === "overview" && <>
      <div className="mb-12 grid grid-cols-2 gap-8 border-b pb-10 sm:grid-cols-4">
        {[{label:"Invités",value:data.guests.length},{label:"Groupes",value:data.groups.length},{label:"Événements",value:data.events.length},{label:"Envois réels",value:0}].map(item=><div key={item.label}><p className="font-display text-5xl">{item.value}</p><p className="mt-2 text-sm text-muted-foreground">{item.label}</p></div>)}
      </div>
      <div className="grid gap-12 md:grid-cols-2">
        <section><h2 className="font-display text-3xl">À préparer</h2><div className="mt-6 space-y-5"><p className="flex gap-3 text-sm leading-6"><Clock3 className="mt-1 size-4 shrink-0 text-stationery-gold" />Valider le domaine d’envoi des e-mails.</p><p className="flex gap-3 text-sm leading-6"><Clock3 className="mt-1 size-4 shrink-0 text-stationery-gold" />Ajouter le second compte administrateur.</p><p className="flex gap-3 text-sm leading-6"><Clock3 className="mt-1 size-4 shrink-0 text-stationery-gold" />Compléter la date et le lieu de l’événement.</p></div><Button variant="link" className="mt-5 px-0" onClick={()=>setTab("services")}>Voir les services →</Button></section>
        <section><h2 className="font-display text-3xl">Vos invitations</h2>{data.groups.map(group=><div key={group.id} className="mt-6 border-b pb-5"><p>{group.display_name}</p><p className="mt-2 text-sm text-muted-foreground">{data.guests.filter(g=>g.group_id===group.id).map(g=>g.name).join(" · ")}</p></div>)}<Button variant="link" className="mt-5 px-0" onClick={()=>setTab("groups")}>Voir les invités →</Button></section>
      </div>
    </>}
    {tab === "guests" && <section><div className="flex flex-wrap items-center justify-between gap-5"><h2 className="font-display text-3xl">Invités et groupes</h2><Input aria-label="Rechercher un invité" placeholder="Rechercher un invité" value={search} onChange={e=>setSearch(e.target.value)} className="h-11 max-w-xs" /></div><div className="mt-7 divide-y">{filtered.map(guest=><div key={guest.id} className="grid gap-2 py-5 sm:grid-cols-2"><p>{guest.name}</p><p className="text-sm text-muted-foreground">{data.groups.find(g=>g.id===guest.group_id)?.display_name}</p></div>)}{!filtered.length && <p className="py-6 text-sm text-muted-foreground">Aucun invité trouvé.</p>}</div></section>}
    {["groups","replies","messages","content","seating","photos","exports"].includes(tab) && <AdminWeddingSuite key={tab} tab={tab} />}
    {tab === "event" && <section className="max-w-xl"><h2 className="font-display text-3xl">L’événement</h2><p className="mt-2 text-sm text-muted-foreground">Brouillon · non publié</p>{firstEvent && <form onSubmit={submitEvent} className="mt-7 space-y-6">
      <div><label htmlFor="event-name" className="mb-2 block text-sm">Nom de l’événement</label><Input id="event-name" name="name" defaultValue={jsonText(firstEvent.name)} required /></div>
      <div><label htmlFor="event-venue" className="mb-2 block text-sm">Lieu</label><Input id="event-venue" name="venue" defaultValue={jsonText(firstEvent.venue)} /></div>
      <div><label htmlFor="event-start" className="mb-2 block text-sm">Date et heure avec décalage UTC</label><Input id="event-start" name="starts" placeholder="2027-06-12T16:00:00+02:00" defaultValue={firstEvent.starts_at ?? ""} /><p className="mt-2 text-xs text-muted-foreground">Inclure le décalage horaire, par exemple +02:00.</p></div>
      <div><label htmlFor="event-zone" className="mb-2 block text-sm">Fuseau horaire du lieu</label><Input id="event-zone" name="zone" placeholder="Europe/Paris" defaultValue={firstEvent.time_zone ?? ""} required /></div>
      <Button disabled={busy} className="h-11"><Save />{busy?"Enregistrement…":"Enregistrer"}</Button>
      {message && <p role="status" className="text-sm text-muted-foreground">{message}</p>}
    </form>}</section>}
    {tab === "services" && <section><h2 className="font-display text-3xl">Services et confidentialité</h2><p className="mt-3 text-sm text-muted-foreground">Les invitations et annonces restent désactivées. Seuls les codes de test de Philippe sont autorisés.</p><div className="mt-7 divide-y">{services.map(service=><div key={service.name} className="flex flex-wrap items-start justify-between gap-4 py-6"><div><h3 className="font-medium">{service.name}</h3><p className="mt-2 max-w-lg text-sm leading-6 text-muted-foreground">{service.detail}</p></div><span className="flex items-center gap-2 text-sm text-muted-foreground">{service.ready ? <Check className="size-4 text-primary" />:service.name==="WhatsApp"?<Pause className="size-4" />:<Clock3 className="size-4 text-stationery-gold" />}{service.state}</span></div>)}</div></section>}
    {tab === "audit" && <section><h2 className="font-display text-3xl">Journal des modifications</h2><div className="mt-7 divide-y">{data.audit.map((entry,index)=><div key={`${entry.recorded_at}-${index}`} className="flex flex-wrap justify-between gap-3 py-5 text-sm"><span>{entry.record_type==="wedding_events"?"Événement modifié":"Réglages modifiés"}</span><time className="text-muted-foreground">{new Date(entry.recorded_at).toLocaleString("fr-FR")}</time></div>)}{!data.audit.length && <p className="text-sm text-muted-foreground">Aucune modification pour le moment.</p>}</div></section>}
  </div>;
}