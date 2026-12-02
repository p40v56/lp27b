import { Fragment, useState, useEffect, useRef, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { ArrowLeft, CalendarPlus, LogOut, Navigation } from "lucide-react";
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
import { Seating, Memories, type SeatingData } from "./guest-extras";
import { LanguageChoice } from "./language-choice";
import { ProgrammeTimeline } from "./programme-timeline";
import garden from "@/assets/public-garden.asset.json";

export type InvitationView = "card" | "space";

export function InvitationPage({
  groupId,
  section,
  view = "card",
}: {
  groupId?: string;
  section?: string;
  view?: InvitationView;
}) {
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
    <PrivateInvitation
      data={query.data}
      view={view}
      {...(section ? { section } : {})}
      preview={!!groupId}
    />
  );
}

/**
 * The frame every private page shares with the landing page: the garden behind,
 * the language choice on top, and one white card inside a double gold line.
 */
function InvitationShell({
  locale,
  onLocale,
  wide = false,
  preview = false,
  children,
}: {
  locale: WeddingLocale;
  onLocale: (locale: WeddingLocale) => void;
  wide?: boolean;
  preview?: boolean;
  children: ReactNode;
}) {
  return (
    <main
      className="invitation-shell"
      data-preview={preview}
      dir={localeDirection(locale)}
      lang={locale === "ar-Latn" ? "ar" : locale}
    >
      <img className="invitation-shell-art" src={garden.url} alt="" />
      <LanguageChoice locale={locale} onChange={onLocale} />
      <div className={wide ? "invitation-card invitation-card-wide" : "invitation-card"}>
        {children}
      </div>
    </main>
  );
}

export function PrivateInvitation({
  data,
  section,
  view = "card",
  preview = false,
}: {
  data: InvitationData;
  section?: string;
  view?: InvitationView;
  preview?: boolean;
}) {
  const cache = useQueryClient();
  const navigate = useNavigate();
  const update = useServerFn(updateGuestDetails);
  const initial = data.recipient?.preferred_language ?? data.group.preferred_language;
  const [locale, setLocale] = useState<WeddingLocale>(
    initial === "en" || initial === "ar" || initial === "ar-Latn" ? initial : "fr",
  );
  // The administrators' preview lives inside a dialog: it switches between the
  // card and the guest space in place instead of changing the address.
  const [previewView, setPreviewView] = useState<InvitationView>(view);
  const current = preview ? previewView : view;
  const weddingDay = data.settings.weddingDay;
  const design = invitationDesignCopy[locale];
  const [password, setPassword] = useState("");
  const [passwordMessage, setPasswordMessage] = useState("");
  const copy = guestCopy[locale];
  const text = (v: unknown) => guestText(v, locale, data.settings.defaultLanguage);
  const currentSection = section ? data.sections.find((s) => s.slug === section) : null;

  // The guest space is a set of pages, one per section, reached from its menu.
  // Each page has its own address (/reponse#seating), so links and the back button work.
  const extraSections = data.sections.filter(
    (s) => !["welcome", "travel", "privacy"].includes(s.slug),
  );
  const menu: [string, string][] = [
    ["replies", copy.replies],
    ["itinerary", copy.itinerary],
    ["playlist", copy.playlist],
    ...extraSections.map((s): [string, string] => [`section-${s.slug}`, text(s.title)]),
    ["seating", copy.table],
    ["photos", copy.photos],
  ];
  const pageIds = menu.map(([id]) => id).join("|");
  // On the wedding day the guest space opens on the table plan.
  const home = weddingDay ? "seating" : "replies";
  const [page, setPage] = useState(home);
  const top = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (preview || section || current !== "space") return;
    const read = () => {
      const target = decodeURIComponent(window.location.hash.slice(1));
      setPage(pageIds.split("|").includes(target) ? target : home);
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, [preview, section, current, pageIds, home]);

  function openPage(id: string) {
    // In the administrators' preview the address is left alone.
    if (preview || window.location.hash.slice(1) === id) setPage(id);
    else window.location.hash = id;
    requestAnimationFrame(() => {
      const bar = top.current;
      if (typeof bar?.scrollIntoView !== "function") return;
      bar.scrollIntoView({
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches
          ? "instant"
          : "smooth",
        block: "start",
      });
    });
  }
  function openSpace(target?: string) {
    if (preview) {
      setPreviewView("space");
      setPage(target ?? home);
    } else void navigate({ to: "/reponse", ...(target ? { hash: target } : {}) });
  }
  function openCard() {
    if (preview) setPreviewView("card");
    else void navigate({ to: "/invitation" });
  }
  async function changeLocale(value: WeddingLocale) {
    setLocale(value);
    if (preview) return;
    // Remember the choice for the next page and the next visit.
    cache.setQueryData<InvitationData | null>(["guest-invitation", "own"], (old) =>
      old?.recipient ? { ...old, recipient: { ...old.recipient, preferred_language: value } } : old,
    );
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

  if (section)
    return (
      <InvitationShell locale={locale} onLocale={changeLocale} wide preview={preview}>
        <Button variant="link" asChild className="space-back">
          <Link to="/reponse">
            <ArrowLeft className="size-4 rtl:rotate-180" />
            {copy.replies}
          </Link>
        </Button>
        <h1 className="mt-6 font-display text-4xl sm:text-5xl">{text(currentSection?.title)}</h1>
        <div className="mt-8 whitespace-pre-wrap text-base leading-8">
          {text(currentSection?.body)}
        </div>
      </InvitationShell>
    );

  if (current === "card")
    return (
      <InvitationShell locale={locale} onLocale={changeLocale} preview={preview}>
        <PrivatePostcard
          data={data}
          locale={locale}
          onReply={() => openSpace()}
          onFindTable={() => openSpace("seating")}
        />
      </InvitationShell>
    );

  return (
    <InvitationShell locale={locale} onLocale={changeLocale} wide preview={preview}>
      <div className="space-top" ref={top}>
        <Button variant="link" className="space-back" onClick={openCard}>
          <ArrowLeft className="size-4 rtl:rotate-180" />
          {design.back}
        </Button>
        <nav aria-label={copy.invitation} className="space-links">
          {menu.map(([id, label]) => (
            <a
              key={id}
              href={`#${id}`}
              aria-current={page === id ? "page" : undefined}
              onClick={(event) => {
                event.preventDefault();
                openPage(id);
              }}
            >
              {label}
            </a>
          ))}
          {data.sections.some((s) => s.slug === "travel") && !preview && (
            <Link to="/infos">{copy.travel}</Link>
          )}
        </nav>
      </div>
      <div className="space-pages">
        {/* The reply stays in place while other pages are read, so nothing typed is lost. */}
        <div hidden={page !== "replies"}>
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
                <form onSubmit={createPassword} className="mt-8 flex max-w-xl flex-wrap gap-3">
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
        </div>
        {page === "itinerary" && (
          <section id="itinerary" className="wedding-section scroll-mt-24">
            {data.programme.length > 0 ? (
              <ProgrammeTimeline
                moments={data.programme}
                locale={locale}
                fallback={data.settings.defaultLanguage}
                heading={copy.itinerary}
                directions={copy.directions}
              />
            ) : (
              <>
                <h2 className="font-display text-4xl sm:text-5xl">{copy.itinerary}</h2>
                <p className="mt-6 text-muted-foreground">{copy.empty}</p>
              </>
            )}
            {data.events.some((e) => e.starts_at || text(e.venue)) && (
              <div className="programme-links">
                {data.events.map((e) => {
                  const directions = mapsUrl(text(e.venue));
                  if (!directions && !e.starts_at) return null;
                  return (
                    <Fragment key={e.id}>
                      {data.events.length > 1 && (
                        <span className="programme-links-name">{text(e.name)}</span>
                      )}
                      {directions && (
                        <Button variant="link" asChild>
                          <a
                            href={directions}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`${copy.directions} — ${text(e.name)}`}
                          >
                            <Navigation />
                            {copy.directions}
                          </a>
                        </Button>
                      )}
                      {e.starts_at && (
                        <Button
                          variant="link"
                          aria-label={`${copy.calendar} — ${text(e.name)}`}
                          onClick={() =>
                            downloadText("invitation.ics", calendarFile(e, locale), "text/calendar")
                          }
                        >
                          <CalendarPlus />
                          {copy.calendar}
                        </Button>
                      )}
                    </Fragment>
                  );
                })}
              </div>
            )}
          </section>
        )}
        {page === "playlist" && (
          <section id="playlist" className="wedding-section scroll-mt-24">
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
        )}
        {extraSections.map(
          (s) =>
            page === `section-${s.slug}` && (
              <section key={s.id} className="wedding-section">
                <h2 className="font-display text-4xl sm:text-5xl">{text(s.title)}</h2>
                <p className="mt-6 whitespace-pre-wrap leading-7">{text(s.body)}</p>
              </section>
            ),
        )}
        {page === "seating" && <Seating data={data} locale={locale} />}
        {page === "photos" && <Memories data={data} locale={locale} />}
      </div>
      {!preview && (
        <div className="space-end">
          {data.sections.some((s) => s.slug === "privacy") && (
            <Button asChild variant="link">
              <Link to="/confidentialite">{copy.privacy}</Link>
            </Button>
          )}
          <Button variant="link" onClick={signOut}>
            <LogOut className="size-4" />
            {copy.signOut}
          </Button>
        </div>
      )}
    </InvitationShell>
  );
}
