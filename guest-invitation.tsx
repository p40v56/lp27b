import { useState, useEffect, type FormEvent } from "react";
import { Link } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { LogOut, CalendarPlus, ArrowRight, MapPin, Navigation } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { guestInvitation, updateGuestDetails, type InvitationData } from "@/lib/wedding.functions";
import { guestCopy } from "@/lib/guest-copy";
import { guestText, calendarFile, downloadText, mapsUrl } from "@/lib/wedding-rules";
import { localeDirection, type WeddingLocale } from "@/lib/wedding-copy";
import { supabase } from "@/integrations/supabase/client";
import { PublicPostcard } from "./public-postcard";
import { SongPicker } from "./guest-rsvp";
import { GroupRsvp } from "./group-rsvp";
import { PrivatePostcard } from "./private-postcard";
import { invitationDesignCopy } from "@/lib/invitation-design-copy";
import { Contacts, Seating, Photos, type SeatingData } from "./guest-extras";

function scrollToSection(id: string) {
  requestAnimationFrame(() =>
    document.getElementById(id)?.scrollIntoView({
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ? "instant"
        : "smooth",
    }),
  );
}

export function InvitationPage({ groupId, section }: { groupId?: string; section?: string }) {
  const fetch = useServerFn(guestInvitation);
  const cache = useQueryClient();
  const [offline, setOffline] = useState<SeatingData | null>(null);
  const query = useQuery({
    queryKey: ["guest-invitation", groupId ?? "own"],
    retry: false,
    refetchOnReconnect: true,
    queryFn: async () => {
      const { data, error } = await supabase.auth.getUser();
      if (error || !data.user) return null;
      return fetch({ data: groupId ? { groupId } : {} });
    },
  });
  useEffect(() => {
    const restore = async () => {
      if (navigator.onLine) return;
      const { data } = await supabase.auth.getSession();
      const saved = localStorage.getItem("wedding-seating");
      if (data.session && saved) {
        try {
          const stored = JSON.parse(saved) as { userId: string; data: SeatingData };
          if (stored.userId === data.session.user.id) setOffline(stored.data);
        } catch {
          localStorage.removeItem("wedding-seating");
        }
      }
    };
    void restore();
    const reconnect = () => {
      setOffline(null);
      void cache.invalidateQueries({ queryKey: ["guest-invitation"] });
    };
    window.addEventListener("online", reconnect);
    return () => window.removeEventListener("online", reconnect);
  }, [cache]);
  useEffect(() => {
    if (query.error && navigator.onLine) {
      localStorage.removeItem("wedding-seating");
      setOffline(null);
    }
  }, [query.error]);
  useEffect(() => {
    if (!query.data || groupId) return;
    const data = query.data;
    void supabase.auth.getSession().then(({ data: session }) => {
      if (session.session)
        localStorage.setItem(
          "wedding-seating",
          JSON.stringify({
            userId: session.session.user.id,
            data: {
              tables: data.tables,
              seats: data.seats,
              group: data.group,
              settings: data.settings,
            },
          }),
        );
    });
  }, [query.data, groupId]);
  if (offline)
    return (
      <main className="mx-auto max-w-6xl px-6">
        <p className="pt-8 text-sm text-muted-foreground">{guestCopy.fr.offline}</p>
        <Seating data={offline} locale="fr" />
      </main>
    );
  if (query.isPending)
    return (
      <main className="flex min-h-svh items-center justify-center bg-background">
        <p role="status" className="font-display text-2xl">
          {guestCopy.fr.waiting}
        </p>
      </main>
    );
  if (!query.data || query.error) return <PublicPostcard />;
  return (
    <PrivateInvitation data={query.data} {...(section ? { section } : {})} preview={!!groupId} />
  );
}

export function PrivateInvitation({
  data,
  section,
  preview = false,
}: {
  data: InvitationData;
  section?: string;
  preview?: boolean;
}) {
  const cache = useQueryClient();
  const update = useServerFn(updateGuestDetails);
  const initial = data.recipient?.preferred_language ?? data.group.preferred_language;
  const [locale, setLocale] = useState<WeddingLocale>(
    initial === "en" || initial === "ar" || initial === "ar-Latn" ? initial : "fr",
  );
  const weddingDay = data.settings.weddingDay;
  // A returning group, the wedding day and a direct link (the venue QR code opens
  // #seating) all skip the "reply" tap and show the whole space straight away.
  const [open, setOpen] = useState(
    () =>
      weddingDay ||
      data.responses.length > 0 ||
      (typeof window !== "undefined" && !preview && window.location.hash.length > 1),
  );
  const design = invitationDesignCopy[locale];
  const [password, setPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const copy = guestCopy[locale];
  const text = (v: unknown) => guestText(v, locale, data.settings.defaultLanguage);
  const currentSection = section ? data.sections.find((s) => s.slug === section) : null;

  useEffect(() => {
    if (preview || section) return;
    const target = window.location.hash.slice(1);
    if (target) scrollToSection(target);
  }, [preview, section]);

  function show(id: string) {
    setOpen(true);
    scrollToSection(id);
  }
  async function changeLocale(value: WeddingLocale) {
    setLocale(value);
    if (!preview)
      try {
        await update({ data: { kind: "language", groupId: data.group.id, locale: value } });
      } catch {
        // The page still switches language; only the saved preference is left unchanged.
      }
  }
  async function signOut() {
    localStorage.removeItem("wedding-seating");
    await cache.cancelQueries();
    await supabase.auth.signOut();
    cache.clear();
    window.location.assign("/");
  }
  async function createPassword(e: FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.updateUser({ password });
    setPasswordMessage(error ? copy.error : copy.passwordSaved);
    setPassword("");
  }

  const activeGuests = data.guests.filter(
    (g) =>
      !g.is_plus_one || data.slots.some((s) => s.guest_id === g.id && s.state === "registered"),
  );
  const savedReplies = data.responses.filter(
    (r) =>
      activeGuests.some((g) => g.id === r.guest_id) && data.events.some((e) => e.id === r.event_id),
  );
  const promised = data.songs.filter((s) => activeGuests.some((g) => g.id === s.guest_id));
  if (section && !currentSection) return <PublicPostcard />;

  const seating = <Seating data={data} locale={locale} />;
  return (
    <main
      className="bg-background"
      dir={localeDirection(locale)}
      lang={locale === "ar-Latn" ? "ar" : locale}
    >
      <header className="sticky top-0 z-20 border-b bg-background/95 px-5 py-3 backdrop-blur-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3">
          <Button variant="ghost" asChild className="font-display text-xl">
            <Link to="/invitation">{copy.invitation}</Link>
          </Button>
          <div className="flex flex-wrap items-center gap-1">
            {weddingDay && !section && (
              <Button size="sm" onClick={() => show("seating")}>
                <MapPin />
                {copy.table}
              </Button>
            )}
            {(["fr", "en", "ar", "ar-Latn"] as const).map((l) => (
              <Button
                key={l}
                size="sm"
                variant={locale === l ? "secondary" : "ghost"}
                onClick={() => changeLocale(l)}
              >
                {l === "ar" ? "عربي" : l === "ar-Latn" ? "3arabi" : l.toUpperCase()}
              </Button>
            ))}
            {!preview && (
              <Button
                size="icon"
                variant="ghost"
                aria-label={copy.signOut}
                title={copy.signOut}
                onClick={signOut}
              >
                <LogOut />
              </Button>
            )}
          </div>
        </div>
      </header>
      {section ? (
        <section className="mx-auto min-h-[70svh] max-w-3xl px-6 py-16">
          <Button variant="link" asChild className="mb-8 px-0">
            <Link to="/invitation">← {copy.invitation}</Link>
          </Button>
          <h1 className="font-display text-5xl">{text(currentSection?.title)}</h1>
          <div className="mt-8 whitespace-pre-wrap text-base leading-8">
            {text(currentSection?.body)}
          </div>
        </section>
      ) : (
        <>
          <PrivatePostcard
            data={data}
            locale={locale}
            onReply={() => show("replies")}
            onFindTable={() => show("seating")}
          />
          {open && (
            <>
              <nav
                aria-label={copy.invitation}
                className="mx-auto flex max-w-6xl flex-wrap gap-1 border-b px-5 py-4"
              >
                {[
                  ["replies", copy.replies],
                  ["itinerary", copy.itinerary],
                  ["playlist", copy.playlist],
                  ["seating", copy.table],
                  ["photos", copy.photos],
                ].map(([id, label]) => (
                  <Button key={id} asChild variant="ghost">
                    <a href={`#${id}`}>{label}</a>
                  </Button>
                ))}
              </nav>
              <div className="mx-auto max-w-6xl px-6 sm:px-10">
                {weddingDay && seating}
                <GroupRsvp data={data} locale={locale} />
                {savedReplies.length > 0 && (
                  <section className="wedding-section">
                    <h2 className="font-display text-3xl">{copy.confirmation}</h2>
                    <div className="my-6 divide-y">
                      {savedReplies.map((r) => (
                        <p key={r.id} className="py-3 text-sm">
                          {data.guests.find((g) => g.id === r.guest_id)?.name} ·{" "}
                          {text(data.events.find((e) => e.id === r.event_id)?.name)} ·{" "}
                          {r.attending ? copy.yes : copy.no}
                          {r.attending && r.meal ? ` · ${r.meal}` : ""}
                        </p>
                      ))}
                    </div>
                    {promised.length > 0 && (
                      <>
                        <h3 className="font-display text-xl">{copy.songsPromised}</h3>
                        <ul className="mb-6 mt-3 space-y-2 text-sm">
                          {promised.map((s) => (
                            <li key={s.id}>
                              {data.guests.find((g) => g.id === s.guest_id)?.name} — {s.title}
                              {s.artist ? ` · ${s.artist}` : ""}
                            </li>
                          ))}
                        </ul>
                      </>
                    )}
                    <p className="text-sm text-muted-foreground">{copy.notice}</p>
                    <p className="mt-3 break-all text-sm" dir="ltr">
                      {data.contacts.map((c) => c.destination).join(" · ")}
                    </p>
                    {!preview && (
                      <form
                        onSubmit={createPassword}
                        className="mt-8 flex max-w-xl flex-wrap gap-3"
                      >
                        <Input
                          aria-label={copy.password}
                          placeholder={copy.password}
                          type="password"
                          autoComplete="new-password"
                          minLength={12}
                          required
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          className="min-w-48 flex-1"
                        />
                        <Button variant="outline">{copy.passwordSave}</Button>
                        {passwordMessage && (
                          <p role="status" className="w-full text-sm">
                            {passwordMessage}
                          </p>
                        )}
                      </form>
                    )}
                  </section>
                )}
                <Contacts data={data} locale={locale} />
                <section id="itinerary" className="wedding-section scroll-mt-24">
                  <p className="wedding-eyebrow">❦</p>
                  <h2 className="font-display text-4xl">{copy.itinerary}</h2>
                  <div className="mt-8 divide-y">
                    {data.events.map((e) => {
                      const directions = mapsUrl(text(e.venue));
                      return (
                        <article
                          key={e.id}
                          className="grid gap-4 py-6 sm:grid-cols-[140px_1fr_auto]"
                        >
                          <time className="font-display text-2xl">
                            {e.starts_at
                              ? new Date(e.starts_at).toLocaleString(
                                  locale === "ar-Latn" ? "ar-LB" : locale,
                                  {
                                    timeZone: e.time_zone ?? "UTC",
                                    month: "short",
                                    day: "numeric",
                                    hour: "2-digit",
                                    minute: "2-digit",
                                  },
                                )
                              : "—"}
                          </time>
                          <div>
                            <h3 className="font-display text-3xl">{text(e.name)}</h3>
                            <p className="mt-2 text-sm text-muted-foreground">{text(e.venue)}</p>
                            <p className="mt-2 text-sm">
                              {activeGuests
                                .filter((g) =>
                                  data.eligibility.some(
                                    (x) => x.guest_id === g.id && x.event_id === e.id,
                                  ),
                                )
                                .map((g) => g.name)
                                .join(" · ")}
                            </p>
                          </div>
                          <div className="flex gap-1">
                            {directions && (
                              <Button variant="ghost" size="icon" asChild>
                                <a
                                  href={directions}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  aria-label={`${copy.directions} — ${text(e.name)}`}
                                  title={copy.directions}
                                >
                                  <Navigation />
                                </a>
                              </Button>
                            )}
                            {e.starts_at && (
                              <Button
                                variant="ghost"
                                size="icon"
                                aria-label={`${copy.calendar} — ${text(e.name)}`}
                                title={copy.calendar}
                                onClick={() =>
                                  downloadText(
                                    "invitation.ics",
                                    calendarFile(e, locale),
                                    "text/calendar",
                                  )
                                }
                              >
                                <CalendarPlus />
                              </Button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                  {!data.events.length && (
                    <p className="mt-6 text-muted-foreground">{copy.empty}</p>
                  )}
                </section>
                <section id="playlist" className="wedding-section music-section scroll-mt-24">
                  <p className="section-kicker">♫</p>
                  <h2 className="font-display text-4xl sm:text-5xl">{design.music}</h2>
                  <p className="mt-3 text-muted-foreground">{design.musicIntro}</p>
                  <div className="mt-8 grid gap-8 lg:grid-cols-2">
                    {activeGuests.map((g) => (
                      <div key={g.id}>
                        <h3 className="mb-5 font-display text-2xl">{g.name}</h3>
                        <SongPicker guestId={g.id} data={data} locale={locale} />
                      </div>
                    ))}
                  </div>
                </section>
                {data.sections
                  .filter((s) => !["welcome", "travel", "privacy"].includes(s.slug))
                  .map((s) => (
                    <section key={s.id} className="wedding-section">
                      <h2 className="font-display text-3xl">{text(s.title)}</h2>
                      <p className="mt-6 whitespace-pre-wrap leading-7">{text(s.body)}</p>
                    </section>
                  ))}
                {data.sections.some((s) => s.slug === "travel") && (
                  <section className="wedding-section">
                    <Button asChild variant="outline">
                      <Link to="/infos">
                        {copy.travel}
                        <ArrowRight />
                      </Link>
                    </Button>
                  </section>
                )}
                {!weddingDay && seating}
                <Photos data={data} locale={locale} />
              </div>
            </>
          )}
        </>
      )}
      <footer className="mx-auto flex max-w-6xl flex-wrap justify-between gap-4 border-t px-6 py-8 text-sm">
        <span className="font-display text-xl">❦</span>
        {data.sections.some((s) => s.slug === "privacy") && (
          <Button asChild variant="link">
            <Link to="/confidentialite">{copy.privacy}</Link>
          </Button>
        )}
      </footer>
    </main>
  );
}
