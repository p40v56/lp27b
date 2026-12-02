import { useState, type FormEvent } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { Check, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Field, Choice } from "./wedding-fields";
import { prepareMessage, type ManagementData } from "@/lib/wedding.functions";

export type MessageKind = "announcement" | "reminder" | "invitation" | "seating";
export type MessagePreset = { kind: MessageKind; groups: string[]; subject: string; body: string };

/**
 * Composes a message, shows the exact recipients and text before anything is
 * recorded, and keeps the history. Sending stays a simulation until the sender
 * domain is verified; a reminder lists only groups that still owe an answer.
 */
export function MessageManager({ data, preset }: { data: ManagementData; preset?: MessagePreset }) {
  const prepare = useServerFn(prepareMessage);
  const cache = useQueryClient();
  const [groups, setGroups] = useState<string[]>(preset?.groups ?? []);
  const [kind, setKind] = useState<MessageKind>(preset?.kind ?? "announcement");
  const [subject, setSubject] = useState(preset?.subject ?? "");
  const [body, setBody] = useState(preset?.body ?? "");
  const [channels, setChannels] = useState<("email" | "whatsapp")[]>(["email", "whatsapp"]);
  const [preview, setPreview] = useState<Awaited<ReturnType<typeof prepare>> | null>(null);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(e?: FormEvent, record = false) {
    e?.preventDefault();
    setBusy(true);
    setMessage("");
    try {
      const result = await prepare({ data: { groups, subject, body, channels, kind, record } });
      setPreview(result);
      if (record) {
        await cache.invalidateQueries({ queryKey: ["wedding-management"] });
        setMessage("Simulation enregistrée. Aucun message n’a quitté le site.");
        setPreview(null);
      }
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Simulation impossible.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section>
      <h2 className="font-display text-3xl">Messages et suivi</h2>
      <p className="mt-3 text-sm text-muted-foreground">
        Simulation uniquement · envoi officiel en attente du domaine · WhatsApp suspendu
      </p>
      <form onSubmit={submit} className="mt-8 grid gap-8 lg:grid-cols-[260px_1fr]">
        <div>
          <Choice
            label="Type de message"
            value={kind}
            onChange={(v) => setKind(v as MessageKind)}
            options={[
              { value: "announcement", label: "Annonce" },
              { value: "invitation", label: "Invitation" },
              { value: "reminder", label: "Rappel RSVP" },
              { value: "seating", label: "Placement du jour J" },
            ]}
          />
          <Button
            type="button"
            variant="link"
            className="my-3 px-0"
            onClick={() => setGroups(data.groups.map((g) => g.id))}
          >
            Sélectionner tous les groupes
          </Button>
          <div className="space-y-4">
            {data.groups.map((g) => (
              <label key={g.id} className="flex items-start gap-3 text-sm">
                <Checkbox
                  checked={groups.includes(g.id)}
                  onCheckedChange={(v) =>
                    setGroups((old) => (v ? [...old, g.id] : old.filter((id) => id !== g.id)))
                  }
                />
                {g.display_name}
              </label>
            ))}
          </div>
        </div>
        <div className="space-y-5">
          <Field label="Objet">
            <Input value={subject} onChange={(e) => setSubject(e.target.value)} required />
          </Field>
          <Field label="Message exact">
            <Textarea
              className="min-h-40"
              value={body}
              onChange={(e) => setBody(e.target.value)}
              required
            />
          </Field>
          {kind === "reminder" && (
            <p className="text-xs text-muted-foreground">
              Un rappel n’est adressé qu’aux groupes sans réponse ou partiels, et précise ce qui
              manque à chacun.
            </p>
          )}
          <div className="flex gap-6">
            {(["email", "whatsapp"] as const).map((c) => (
              <label key={c} className="flex items-center gap-3 text-sm">
                <Checkbox
                  checked={channels.includes(c)}
                  onCheckedChange={(v) =>
                    setChannels((old) => (v ? [...old, c] : old.filter((x) => x !== c)))
                  }
                />
                {c === "email" ? "E-mail" : "WhatsApp"}
              </label>
            ))}
          </div>
          <Button disabled={busy || !groups.length || !channels.length}>
            <Eye />
            Voir les destinataires et le message
          </Button>
        </div>
      </form>
      {message && (
        <p role="status" className="mt-6 text-sm">
          {message}
        </p>
      )}
      {!preset && (
        <>
          <h3 className="mb-5 mt-12 font-display text-2xl">Historique des simulations</h3>
          {data.sends.map((send) => (
            <div key={send.id} className="border-b py-5">
              <p className="font-medium">{send.subject}</p>
              <time className="text-xs text-muted-foreground">
                {new Date(send.created_at).toLocaleString("fr-FR")}
              </time>
              <div className="mt-3 space-y-2">
                {data.deliveries
                  .filter((d) => d.send_id === send.id)
                  .map((d) => (
                    <p key={d.id} className="break-all text-sm">
                      {d.channel} · {d.destination} · {d.status === "dry_run" ? "Simulé" : "Ignoré"}{" "}
                      · {d.reason}
                    </p>
                  ))}
              </div>
            </div>
          ))}
        </>
      )}
      <Dialog open={!!preview} onOpenChange={(v) => !v && setPreview(null)}>
        <DialogContent className="max-h-[85svh] max-w-2xl overflow-y-auto">
          <DialogTitle>{preview?.subject}</DialogTitle>
          <DialogDescription>Simulation : aucun envoi réel.</DialogDescription>
          <p className="whitespace-pre-wrap text-sm leading-6">{preview?.body}</p>
          {preview && !preview.destinations.length && (
            <p className="text-sm text-muted-foreground">
              Aucun destinataire pour cette sélection.
            </p>
          )}
          <div className="divide-y">
            {preview?.destinations.map((d) => (
              <p key={`${d.channel}-${d.destination}`} className="break-all py-3 text-sm">
                {d.channel} · {d.destination}
                <span className="block text-xs text-muted-foreground">{d.reason}</span>
              </p>
            ))}
          </div>
          <Button
            disabled={busy || !preview?.destinations.length}
            onClick={() => submit(undefined, true)}
          >
            <Check />
            Enregistrer cette simulation
          </Button>
        </DialogContent>
      </Dialog>
    </section>
  );
}
