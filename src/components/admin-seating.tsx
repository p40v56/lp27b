import { useState, type FormEvent, type MouseEvent } from "react";
import { Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, Choice } from "./wedding-fields";
import { FloorPlan } from "./seating-plan";
import { readSettings } from "@/lib/wedding-settings";
import type { ManagementData, ManageInput } from "@/lib/wedding.functions";

type Act = (input: ManageInput) => Promise<boolean>;

/**
 * Tables are placed by clicking the room plan, the same plan guests will see.
 * Publishing changes only that one setting, leaving every other setting as it is.
 */
export function SeatingManager({
  data,
  act,
  busy,
}: {
  data: ManagementData;
  act: Act;
  busy: boolean;
}) {
  const settings = readSettings(data.settings);
  const [name, setName] = useState("");
  const [capacity, setCapacity] = useState("8");
  const [x, setX] = useState("50");
  const [y, setY] = useState("50");
  const [id, setId] = useState("");
  const tables = [...data.tables].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { numeric: true }),
  );
  const seatedIds = new Set(data.seats.map((s) => s.guest_id));
  const guests = data.guests.filter(
    (g) =>
      !g.is_plus_one || data.slots.some((s) => s.guest_id === g.id && s.state === "registered"),
  );
  const unseated = guests.filter((g) => !seatedIds.has(g.id)).length;
  // While a table is being edited, the plan previews the position typed or clicked.
  const drawn = data.tables.map((t) => (t.id === id ? { ...t, x: Number(x), y: Number(y) } : t));

  function edit(tableId: string) {
    const table = data.tables.find((t) => t.id === tableId);
    if (!table) return;
    setId(table.id);
    setName(table.name);
    setCapacity(String(table.capacity));
    setX(String(table.x));
    setY(String(table.y));
  }
  function place(event: MouseEvent<HTMLDivElement>) {
    const target = event.target as HTMLElement;
    if (target.closest(".floor-table")) return;
    const plan = target.closest(".floor-plan");
    if (!plan) return;
    const box = plan.getBoundingClientRect();
    setX(
      String(
        Math.min(100, Math.max(0, Math.round(((event.clientX - box.left) / box.width) * 100))),
      ),
    );
    setY(
      String(
        Math.min(100, Math.max(0, Math.round(((event.clientY - box.top) / box.height) * 100))),
      ),
    );
  }
  async function submit(e: FormEvent) {
    e.preventDefault();
    const saved = await act({
      kind: "table",
      name,
      capacity: Number(capacity),
      x: Number(x),
      y: Number(y),
      ...(id ? { id } : {}),
    });
    if (saved) {
      setName("");
      setId("");
    }
  }

  return (
    <section>
      <h2 className="font-display text-3xl">Le placement</h2>
      <div className="mt-6 flex flex-wrap gap-3">
        <Button
          variant={settings.seatingPublished ? "secondary" : "outline"}
          disabled={busy}
          onClick={() =>
            act({ kind: "settings", values: { seatingPublished: !settings.seatingPublished } })
          }
        >
          {settings.seatingPublished ? "Masquer le placement" : "Publier le placement"}
        </Button>
        <Button
          variant="outline"
          onClick={async () => {
            const QR = await import("qrcode");
            const url = await QR.toDataURL(`${window.location.origin}/invitation#seating`, {
              width: 1024,
            });
            const a = document.createElement("a");
            a.href = url;
            a.download = "acces-au-placement.png";
            a.click();
          }}
        >
          QR du lieu
        </Button>
      </div>
      <p className="mt-3 text-sm text-muted-foreground">
        {unseated} invité(s) sans table · le mode jour J se règle dans l’onglet Réglages.
      </p>
      <form onSubmit={submit} className="mt-8 grid gap-4 border-y py-6 sm:grid-cols-5">
        <Field label="Nom de la table">
          <Input value={name} onChange={(e) => setName(e.target.value)} required />
        </Field>
        <Field label="Capacité">
          <Input
            type="number"
            value={capacity}
            min={1}
            max={40}
            onChange={(e) => setCapacity(e.target.value)}
            required
          />
        </Field>
        <Field label="Position X (0–100)">
          <Input
            type="number"
            min={0}
            max={100}
            value={x}
            onChange={(e) => setX(e.target.value)}
            required
          />
        </Field>
        <Field label="Position Y (0–100)">
          <Input
            type="number"
            min={0}
            max={100}
            value={y}
            onChange={(e) => setY(e.target.value)}
            required
          />
        </Field>
        <div className="flex gap-2 self-end">
          <Button disabled={busy}>
            <Plus />
            {id ? "Modifier" : "Table"}
          </Button>
          {id && (
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setId("");
                setName("");
              }}
            >
              Annuler
            </Button>
          )}
        </div>
      </form>
      <p className="my-4 text-sm text-muted-foreground">
        Cliquez une table pour la modifier, puis un endroit du plan pour la déplacer. Sans table
        sélectionnée, le clic fixe la position de la prochaine table.
      </p>
      <div onClick={place}>
        <FloorPlan
          tables={drawn}
          seats={data.seats}
          selected={id}
          onSelect={edit}
          label="Plan de salle"
        />
      </div>
      <h3 className="mb-5 mt-10 font-display text-2xl">Attribuer les places</h3>
      <div className="divide-y">
        {guests.map((g) => (
          <div key={g.id} className="grid items-center gap-3 py-3 sm:grid-cols-[1fr_240px]">
            <p className="text-sm">{g.name}</p>
            <Choice
              label={`Table de ${g.name}`}
              value={data.seats.find((s) => s.guest_id === g.id)?.table_id ?? "none"}
              onChange={(v) =>
                act({ kind: "seat", guestId: g.id, tableId: v === "none" ? null : v })
              }
              options={[
                { value: "none", label: "Non placé" },
                ...tables.map((t) => ({
                  value: t.id,
                  label: `${t.name} (${data.seats.filter((s) => s.table_id === t.id).length}/${t.capacity})`,
                })),
              ]}
            />
          </div>
        ))}
      </div>
    </section>
  );
}
