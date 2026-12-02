import { useState, type FormEvent } from "react";
import { Plus, Save, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Field, Choice } from "./wedding-fields";
import { guestText } from "@/lib/wedding-rules";
import {
  instantToZonedTime,
  mealCountLimit,
  mealNameLimit,
  readSettings,
  zonedTimeToInstant,
  type WeddingDayMode,
} from "@/lib/wedding-settings";
import type { ManagementData, ManageInput } from "@/lib/wedding.functions";
import type { WeddingLocale } from "@/lib/wedding-copy";

type Act = (input: ManageInput) => Promise<boolean>;

const languages = [
  { value: "fr", label: "Français" },
  { value: "en", label: "English" },
  { value: "ar", label: "لبناني · arabe" },
  { value: "ar-Latn", label: "Lebanese · latin" },
];
const zones = ["Europe/Paris", "Europe/London", "Asia/Beirut"];

/**
 * The wedding details that used to be written in the code. They are private
 * settings now: guests receive them only once their invitation is verified.
 */
export function SettingsManager({
  data,
  act,
  busy,
}: {
  data: ManagementData;
  act: Act;
  busy: boolean;
}) {
  const saved = readSettings(data.settings);
  const [names, setNames] = useState(saved.coupleNames);
  const [date, setDate] = useState(saved.weddingDate);
  const [venue, setVenue] = useState(saved.weddingVenue);
  const [zone, setZone] = useState(saved.weddingTimeZone);
  const [deadline, setDeadline] = useState(saved.rsvpDeadline);
  const [cutoff, setCutoff] = useState(
    instantToZonedTime(saved.songCutoff || null, saved.weddingTimeZone).slice(0, 10),
  );
  const [meals, setMeals] = useState<string[]>(saved.mealOptions);
  const [songRequired, setSongRequired] = useState(saved.songRequired);
  const [rsvpOpen, setRsvpOpen] = useState(saved.rsvpOpen);
  const [mode, setMode] = useState<WeddingDayMode>(saved.weddingDayMode);
  const [language, setLanguage] = useState<WeddingLocale>(saved.defaultLanguage);
  const [seatingDate, setSeatingDate] = useState(saved.seatingDate);
  const missing = [
    !saved.coupleNames && "vos prénoms",
    !saved.weddingDate && "la date du mariage",
    !saved.weddingVenue && "le lieu",
    !saved.rsvpDeadline && "la date limite de réponse",
  ].filter(Boolean);

  async function submit(e: FormEvent) {
    e.preventDefault();
    await act({
      kind: "settings",
      values: {
        coupleNames: names,
        weddingDate: date,
        weddingVenue: venue,
        weddingTimeZone: zone,
        rsvpDeadline: deadline,
        // Songs close at the end of the chosen day, on the venue's clock.
        songCutoff: cutoff ? (zonedTimeToInstant(`${cutoff}T23:59`, zone) ?? "") : "",
        mealOptions: meals.map((meal) => meal.trim()).filter(Boolean),
        songRequired,
        rsvpOpen,
        weddingDayMode: mode,
        defaultLanguage: language,
        seatingDate,
      },
    });
  }

  return (
    <section className="max-w-3xl">
      <h2 className="font-display text-3xl">Réglages du mariage</h2>
      <p className="mt-3 text-sm text-muted-foreground">
        Ces informations ne figurent ni sur la page publique ni dans le code : elles ne sont
        transmises qu’aux invités connectés.
      </p>
      {!!missing.length && (
        <p role="alert" className="mt-5 border-l-2 border-destructive pl-4 text-sm">
          À compléter pour le faire-part : {missing.join(", ")}. Tant qu’un champ est vide, la ligne
          correspondante n’apparaît pas sur l’invitation.
        </p>
      )}
      <form onSubmit={submit} className="mt-8 space-y-10">
        <fieldset className="grid gap-5 sm:grid-cols-2">
          <legend className="mb-5 font-display text-2xl">Le faire-part</legend>
          <Field label="Vos prénoms, tels qu’ils s’affichent">
            <Input value={names} onChange={(e) => setNames(e.target.value)} maxLength={120} />
          </Field>
          <Field label="Date du mariage">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label="Lieu, tel qu’il s’affiche">
            <Input value={venue} onChange={(e) => setVenue(e.target.value)} maxLength={300} />
          </Field>
          <Field label="Fuseau horaire du lieu">
            <Input
              list="wedding-zones"
              value={zone}
              onChange={(e) => setZone(e.target.value)}
              required
            />
          </Field>
          <datalist id="wedding-zones">
            {zones.map((value) => (
              <option key={value} value={value} />
            ))}
          </datalist>
          <Field label="Date limite de réponse">
            <Input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} />
          </Field>
          <Choice
            label="Langue par défaut"
            value={language}
            onChange={(v) => setLanguage(v as WeddingLocale)}
            options={languages}
          />
        </fieldset>
        <fieldset className="grid gap-5 sm:grid-cols-2">
          <legend className="mb-5 font-display text-2xl">Réponses et chansons</legend>
          <div className="space-y-3 sm:col-span-2">
            <p className="text-sm">Plats proposés aux invités</p>
            {meals.map((meal, index) => (
              <div key={index} className="flex gap-2">
                <Input
                  aria-label={`Plat ${index + 1}`}
                  placeholder={`Plat ${index + 1}`}
                  value={meal}
                  maxLength={mealNameLimit}
                  onChange={(e) =>
                    setMeals((all) => all.map((value, i) => (i === index ? e.target.value : value)))
                  }
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={`Retirer le plat ${index + 1}`}
                  title="Retirer ce plat"
                  onClick={() => setMeals((all) => all.filter((_, i) => i !== index))}
                >
                  <Trash2 />
                </Button>
              </div>
            ))}
            <Button
              type="button"
              variant="outline"
              disabled={meals.length >= mealCountLimit}
              onClick={() => setMeals((all) => [...all, ""])}
            >
              <Plus />
              Ajouter un plat
            </Button>
            <p className="text-xs text-muted-foreground">
              Sans plat dans cette liste, les invités écrivent leur choix librement.
            </p>
          </div>
          <div className="space-y-5">
            <Field label="Dernier jour pour modifier les chansons">
              <Input type="date" value={cutoff} onChange={(e) => setCutoff(e.target.value)} />
            </Field>
            <label className="flex items-center gap-3 text-sm">
              <Checkbox
                checked={songRequired}
                onCheckedChange={(v) => setSongRequired(v === true)}
              />
              Une chanson au moins est obligatoire pour qui vient
            </label>
            <label className="flex items-center gap-3 text-sm">
              <Checkbox checked={rsvpOpen} onCheckedChange={(v) => setRsvpOpen(v === true)} />
              Réponses ouvertes (décocher après le mariage ou pour clore les réponses)
            </label>
          </div>
        </fieldset>
        <fieldset className="grid gap-5 sm:grid-cols-2">
          <legend className="mb-5 font-display text-2xl">Le jour J</legend>
          <Choice
            label="Mode jour J"
            value={mode}
            onChange={(v) => setMode(v as WeddingDayMode)}
            options={[
              { value: "auto", label: "Automatique, le jour du mariage" },
              { value: "on", label: "Activé maintenant" },
              { value: "off", label: "Désactivé" },
            ]}
          />
          <Field label="Texte affiché avant la publication du placement">
            <Input
              value={seatingDate}
              onChange={(e) => setSeatingDate(e.target.value)}
              maxLength={100}
              placeholder="Par exemple : à partir du 20 juin"
            />
          </Field>
        </fieldset>
        <Button disabled={busy}>
          <Save />
          Enregistrer les réglages
        </Button>
      </form>
    </section>
  );
}

type EventRow = ManagementData["events"][number];
function texts(value: unknown) {
  return Object.fromEntries(
    languages.map((l) => [l.value, guestText(value, l.value, "")]),
  ) as Record<WeddingLocale, string>;
}

/** Every event, in each language, with its time entered on the venue's clock. */
export function EventManager({
  data,
  act,
  busy,
}: {
  data: ManagementData;
  act: Act;
  busy: boolean;
}) {
  const [id, setId] = useState(data.events[0]?.id ?? "new");
  const [locale, setLocale] = useState<WeddingLocale>("fr");
  const event = data.events.find((e) => e.id === id);
  return (
    <section className="max-w-3xl">
      <div className="mb-7 flex flex-wrap items-center justify-between gap-4">
        <h2 className="font-display text-3xl">Les événements avec réponse</h2>
        <Button variant="outline" onClick={() => setId("new")}>
          <Plus />
          Événement
        </Button>
      </div>
      <p className="-mt-3 mb-7 text-sm text-muted-foreground">
        C’est à ces événements que chaque invité répond « je serai là » ou « je ne pourrai pas
        venir ». Un seul suffit en général : le mariage. Il doit être publié pour que les boutons de
        présence et le choix du plat apparaissent.
      </p>
      <div className="mb-7 grid gap-3 sm:grid-cols-2">
        <Choice
          label="Événement"
          value={id}
          onChange={setId}
          options={[
            ...data.events.map((e) => ({
              value: e.id,
              label: `${guestText(e.name, "fr") || "Sans nom"}${e.published ? "" : " · non publié"}`,
            })),
            { value: "new", label: "Nouvel événement" },
          ]}
        />
        <Choice
          label="Langue du texte"
          value={locale}
          onChange={(v) => setLocale(v as WeddingLocale)}
          options={languages}
        />
      </div>
      <EventForm key={id} event={event} locale={locale} act={act} busy={busy} />
    </section>
  );
}

function EventForm({
  event,
  locale,
  act,
  busy,
}: {
  event: EventRow | undefined;
  locale: WeddingLocale;
  act: Act;
  busy: boolean;
}) {
  const [names, setNames] = useState(() => texts(event?.name));
  const [venues, setVenues] = useState(() => texts(event?.venue));
  const [zone, setZone] = useState(event?.time_zone || "Europe/Paris");
  const [starts, setStarts] = useState(() =>
    instantToZonedTime(event?.starts_at ?? null, event?.time_zone || "Europe/Paris"),
  );
  const [published, setPublished] = useState(event?.published ?? false);
  const direction = locale === "ar" ? "rtl" : "ltr";

  async function submit(e: FormEvent) {
    e.preventDefault();
    await act({
      kind: "event",
      name: names,
      venue: venues,
      startsLocal: starts,
      timeZone: zone,
      published,
      ...(event ? { id: event.id } : {}),
    });
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <Field label="Nom de l’événement">
        <Input
          dir={direction}
          value={names[locale]}
          onChange={(e) => setNames((all) => ({ ...all, [locale]: e.target.value }))}
          maxLength={200}
        />
      </Field>
      <Field label="Lieu et adresse (sert aussi au bouton d’itinéraire)">
        <Input
          dir={direction}
          value={venues[locale]}
          onChange={(e) => setVenues((all) => ({ ...all, [locale]: e.target.value }))}
          maxLength={500}
        />
      </Field>
      <div className="grid gap-5 sm:grid-cols-2">
        <Field label="Date et heure, à l’heure du lieu">
          <Input type="datetime-local" value={starts} onChange={(e) => setStarts(e.target.value)} />
        </Field>
        <Field label="Fuseau horaire du lieu">
          <Input
            list="event-zones"
            value={zone}
            onChange={(e) => setZone(e.target.value)}
            required
          />
        </Field>
        <datalist id="event-zones">
          {zones.map((value) => (
            <option key={value} value={value} />
          ))}
        </datalist>
      </div>
      <label className="flex items-center gap-3 text-sm">
        <Checkbox checked={published} onCheckedChange={(v) => setPublished(v === true)} />
        Publier cet événement pour les invités concernés
      </label>
      <p className="text-xs text-muted-foreground">
        Une langue laissée vide reprend la langue par défaut. Un nom en français ou en anglais est
        requis.
      </p>
      <Button disabled={busy}>
        <Save />
        Enregistrer
      </Button>
    </form>
  );
}
