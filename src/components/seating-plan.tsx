import { useEffect, useMemo, useRef, useState } from "react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { guestCopy } from "@/lib/guest-copy";
import { tablePositions } from "@/lib/wedding-rules";
import type { InvitationData } from "@/lib/wedding.functions";
import type { WeddingLocale } from "@/lib/wedding-copy";

export type SeatingData = {
  tables: InvitationData["tables"];
  seats: InvitationData["seats"];
  group: Pick<InvitationData["group"], "id">;
  settings: Pick<InvitationData["settings"], "seatingPublished" | "seatingDate">;
};

type Table = SeatingData["tables"][number];
type Seat = SeatingData["seats"][number];

function reducedMotion() {
  return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

/**
 * The room drawn to the administrators' layout. Every table is a button; the
 * tables where the viewing group sits are ringed in gold and carry the names of
 * its members, so a family split across tables sees each of them at a glance.
 */
export function FloorPlan({
  tables,
  seats,
  ownGroupId,
  selected,
  onSelect,
  label,
}: {
  tables: Table[];
  seats: Seat[];
  ownGroupId?: string;
  selected: string;
  onSelect: (tableId: string, position: { x: number; y: number }) => void;
  label: string;
}) {
  const positions = useMemo(() => tablePositions(tables), [tables]);
  const scroller = useRef<HTMLDivElement>(null);
  // On a phone the room is wider than the screen: open it on the group's first table.
  useEffect(() => {
    const box = scroller.current;
    const first = box?.querySelector<HTMLElement>('.floor-table[data-own="true"]');
    if (box && first) box.scrollLeft = first.offsetLeft - box.clientWidth / 2;
  }, [ownGroupId, positions]);
  return (
    <div className="floor-plan-scroll" ref={scroller}>
      <div className="floor-plan" role="group" aria-label={label}>
        {tables.map((table) => {
          const spot = positions.find((p) => p.id === table.id) ?? { x: 50, y: 50 };
          const seated = seats.filter((s) => s.table_id === table.id);
          const own = seated.filter((s) => s.group_id === ownGroupId);
          return (
            <button
              key={table.id}
              type="button"
              id={`plan-${table.id}`}
              className="floor-table"
              data-own={own.length > 0}
              data-selected={selected === table.id}
              aria-pressed={selected === table.id}
              style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
              onClick={() => onSelect(table.id, spot)}
            >
              <span className="floor-table-disc">
                <span className="floor-table-name">{table.name}</span>
                <span className="floor-table-count">
                  {seated.length}/{table.capacity}
                </span>
              </span>
              {own.length > 0 && (
                <span className="floor-table-own">{own.map((s) => s.guest_name).join(" · ")}</span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function Seating({ data, locale }: { data: SeatingData; locale: WeddingLocale }) {
  const copy = guestCopy[locale];
  const [search, setSearch] = useState("");
  const [selected, setSelected] = useState("");
  const own = data.seats.filter((s) => s.group_id === data.group.id);
  const needle = search.trim().toLocaleLowerCase();
  const listed = [...data.tables]
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
    .filter(
      (t) =>
        !needle ||
        t.name.toLocaleLowerCase().includes(needle) ||
        data.seats.some(
          (s) => s.table_id === t.id && s.guest_name.toLocaleLowerCase().includes(needle),
        ),
    );
  const chosen = data.tables.find((t) => t.id === selected);

  function focus(tableId: string) {
    setSearch("");
    setSelected(tableId);
    requestAnimationFrame(() =>
      document.getElementById(`plan-${tableId}`)?.scrollIntoView({
        behavior: reducedMotion() ? "instant" : "smooth",
        block: "center",
        inline: "center",
      }),
    );
  }

  return (
    <section id="seating" className="wedding-section scroll-mt-24">
      <p className="section-kicker">❧</p>
      <h2 className="font-display text-4xl sm:text-5xl">{copy.table}</h2>
      {!data.settings.seatingPublished ? (
        <p className="mt-6 border-l-2 border-stationery-gold pl-5 text-muted-foreground">
          {copy.notPublished} {data.settings.seatingDate}
        </p>
      ) : (
        <>
          <ul className="my-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label={copy.ownTable}>
            {own.map((seat) => (
              <li key={seat.id}>
                <Button
                  variant="outline"
                  className="seat-card"
                  aria-pressed={selected === seat.table_id}
                  onClick={() => focus(seat.table_id)}
                >
                  <span className="font-display text-xl">{seat.guest_name}</span>
                  <span className="text-sm text-stationery-gold">
                    {data.tables.find((t) => t.id === seat.table_id)?.name}
                  </span>
                </Button>
              </li>
            ))}
          </ul>
          <h3 className="mb-2 font-display text-2xl">{copy.planTitle}</h3>
          <p className="mb-4 text-sm text-muted-foreground">{copy.tapTable}</p>
          <FloorPlan
            tables={data.tables}
            seats={data.seats}
            ownGroupId={data.group.id}
            selected={selected}
            onSelect={(id) => setSelected((current) => (current === id ? "" : id))}
            label={copy.allTables}
          />
          {chosen && (
            <div className="floor-detail" role="status">
              <h4 className="font-display text-2xl">{chosen.name}</h4>
              <TableNames seats={data.seats} tableId={chosen.id} ownGroupId={data.group.id} />
            </div>
          )}
          <div className="mb-5 mt-10 flex flex-wrap items-center justify-between gap-4">
            <h3 className="font-display text-2xl">{copy.listTitle}</h3>
            <Input
              type="search"
              className="max-w-xs"
              aria-label={copy.search}
              placeholder={copy.search}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {listed.map((t) => {
              const highlighted = own.some((s) => s.table_id === t.id);
              return (
                <article
                  key={t.id}
                  className={`seating-table ${highlighted || selected === t.id ? "seating-table-own" : ""}`}
                >
                  <h4 className="font-display text-2xl">{t.name}</h4>
                  {highlighted && <p className="my-2 text-xs text-primary">{copy.ownTable}</p>}
                  <TableNames seats={data.seats} tableId={t.id} ownGroupId={data.group.id} />
                </article>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}

function TableNames({
  seats,
  tableId,
  ownGroupId,
}: {
  seats: Seat[];
  tableId: string;
  ownGroupId: string;
}) {
  return (
    <ul className="mt-4 space-y-2">
      {seats
        .filter((s) => s.table_id === tableId)
        .map((s) => (
          <li
            key={s.id}
            className={`text-sm ${s.group_id === ownGroupId ? "font-semibold text-primary" : "text-muted-foreground"}`}
          >
            {s.guest_name}
          </li>
        ))}
    </ul>
  );
}
