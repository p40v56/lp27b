import { useState, type FormEvent } from "react";
import { useServerFn } from "@tanstack/react-start";
import { CircleCheck, CircleDashed, MailCheck, Save } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field } from "./wedding-fields";
import { readSettings } from "@/lib/wedding-settings";
import { sendTestEmail, type ManagementData, type ManageInput } from "@/lib/wedding.functions";

type Act = (input: ManageInput) => Promise<boolean>;

/**
 * Everything that decides whether an e-mail really leaves the site: the
 * address it is sent from, a test that proves the address works, and the two
 * switches. Nothing can be switched on before a test e-mail succeeded.
 */
export function SendingSetup({
  data,
  act,
  busy,
  refresh,
}: {
  data: ManagementData;
  act: Act;
  busy: boolean;
  refresh: () => Promise<unknown>;
}) {
  const settings = readSettings(data.settings);
  const test = useServerFn(sendTestEmail);
  const [email, setEmail] = useState(settings.senderEmail);
  const [name, setName] = useState(settings.senderName);
  const [testing, setTesting] = useState(false);
  const [message, setMessage] = useState("");
  const changed =
    email.trim().toLowerCase() !== settings.senderEmail || name.trim() !== settings.senderName;

  async function save(e: FormEvent) {
    e.preventDefault();
    setMessage("");
    await act({ kind: "settings", values: { senderEmail: email, senderName: name } });
  }
  async function runTest() {
    setTesting(true);
    setMessage("");
    try {
      const result = await test({ data: { origin: window.location.origin } });
      await refresh();
      setMessage(
        `E-mail de test accepté, envoyé à ${result.to}. Vérifiez qu’il arrive bien (et pas dans les indésirables), puis activez les envois.`,
      );
    } catch (error) {
      setMessage(error instanceof Error && error.message ? error.message : "Test impossible.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <section className="mb-14 max-w-3xl border-b pb-10" aria-labelledby="sending-setup">
      <h2 id="sending-setup" className="font-display text-3xl">
        Réglages d’envoi
      </h2>
      <p className="mt-3 text-sm text-muted-foreground">
        Les e-mails partent de cette adresse, qui doit appartenir au domaine vérifié chez votre
        service d’e-mail.
      </p>
      <form onSubmit={save} className="mt-6 grid items-end gap-5 sm:grid-cols-[1fr_1fr_auto]">
        <Field label="Adresse d’expédition">
          <Input
            type="email"
            placeholder="mariage@votre-domaine.fr"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            maxLength={200}
            required
          />
        </Field>
        <Field label="Nom affiché (facultatif)">
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </Field>
        <Button disabled={busy || !changed}>
          <Save />
          Enregistrer
        </Button>
      </form>

      <div className="mt-6 flex flex-wrap items-center gap-4">
        <Button
          type="button"
          variant="outline"
          disabled={busy || testing || changed || !settings.senderEmail}
          onClick={() => void runTest()}
        >
          <MailCheck />
          {testing ? "Envoi du test…" : "M’envoyer un e-mail de test"}
        </Button>
        <p className="flex items-center gap-2 text-sm">
          {settings.senderVerified ? (
            <>
              <CircleCheck className="size-4 text-primary" />
              Adresse prouvée par un e-mail de test
            </>
          ) : (
            <>
              <CircleDashed className="size-4 text-muted-foreground" />
              Adresse pas encore testée
            </>
          )}
        </p>
      </div>
      {message && (
        <p role="status" className="mt-4 border-l-2 border-stationery-gold pl-4 text-sm">
          {message}
        </p>
      )}

      <div className="mt-8 space-y-4">
        <label className="flex items-start gap-3 text-sm">
          <Checkbox
            className="mt-0.5"
            checked={settings.sendingEnabled}
            disabled={busy || !settings.senderVerified}
            onCheckedChange={(v) =>
              void act({ kind: "settings", values: { sendingEnabled: v === true } })
            }
          />
          <span>
            Autoriser l’envoi réel des e-mails aux invités
            <span className="block text-xs text-muted-foreground">
              Décoché, chaque message reste une simulation. Coché, rien ne part non plus sans votre
              confirmation, message par message.
            </span>
          </span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <Checkbox
            className="mt-0.5"
            checked={settings.accessEmailEnabled}
            disabled={busy || !settings.senderVerified}
            onCheckedChange={(v) =>
              void act({ kind: "settings", values: { accessEmailEnabled: v === true } })
            }
          />
          <span>
            Autoriser les invités à recevoir un code de connexion par e-mail
            <span className="block text-xs text-muted-foreground">
              Un invité qui a perdu son lien saisit son adresse sur la page d’accueil et reçoit un
              code à usage unique.
            </span>
          </span>
        </label>
        {!settings.senderVerified && (
          <p className="text-xs text-muted-foreground">
            Ces deux réglages se débloquent après un e-mail de test réussi.
          </p>
        )}
      </div>
    </section>
  );
}
