import { createFileRoute, Link } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { localeDirection, weddingCopy, type WeddingLocale } from "@/lib/wedding-copy";
import garden from "@/assets/public-garden.asset.json";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "Invitation privée | Le jardin" },
    { name: "description", content: "Un jardin à partager. Accès privé sur invitation." },
    { property: "og:title", content: "Invitation privée | Le jardin" },
    { property: "og:description", content: "Un jardin à partager. Accès privé sur invitation." },
    { property: "og:type", content: "website" },
    { name: "twitter:card", content: "summary_large_image" },
    { name: "robots", content: "noindex, nofollow, noarchive" },
  ] }),
  component: Index,
});

function Index() {
  const [locale, setLocale] = useState<WeddingLocale>("fr");
  const [pending, setPending] = useState(false);
  const copy = weddingCopy[locale];
  function requestAccess(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setPending(true);
  }
  return (
    <main className="postcard-page" lang={locale === "ar-Latn" ? "ar" : locale} dir={localeDirection(locale)}>
      <img className="postcard-art" src={garden.url} alt="" fetchPriority="high" />
      <div className="stationery-frame" aria-hidden="true" />
      <header className="postcard-header">
        <nav aria-label="Langue" className="flex items-center gap-1">
          {([['fr', 'FR'], ['en', 'EN'], ['ar', 'عربي'], ['ar-Latn', '3arabi']] as const).map(([value, label]) => (
            <Button key={value} variant="ghost" size="sm" onClick={() => setLocale(value)} aria-pressed={locale === value} className={locale === value ? "language-button language-active" : "language-button"}>{label}</Button>
          ))}
        </nav>
        <Dialog onOpenChange={() => setPending(false)}>
          <DialogTrigger asChild>
            <Button variant="ghost" className="invitation-entry"><span className="entry-key" aria-hidden="true">⌁</span>{copy.signIn}<span aria-hidden="true">↗</span></Button>
          </DialogTrigger>
          <DialogContent className="w-[calc(100%-2rem)] max-w-md rounded-md p-8" dir={localeDirection(locale)}>
            <DialogTitle className="font-display text-3xl font-normal">{copy.title}</DialogTitle>
            <DialogDescription className="leading-relaxed">{copy.description}</DialogDescription>
            <form onSubmit={requestAccess} className="mt-3 space-y-5">
              <div className="space-y-2">
                <label htmlFor="sign-in-email" className="text-sm">{copy.email}</label>
                <Input id="sign-in-email" type="email" required autoComplete="email" dir="ltr" className="h-12" />
              </div>
              <Button type="submit" className="h-12 w-full">{copy.send}<span aria-hidden="true">→</span></Button>
              {pending && <p role="status" className="text-sm leading-relaxed text-muted-foreground">{copy.pending}</p>}
            </form>
          </DialogContent>
        </Dialog>
      </header>
      <div className="postcard-seal" aria-hidden="true">
        <span className="seal-line" />
        <span className="seal-ornament">❦</span>
        <span className="seal-line" />
      </div>
      <div className="absolute bottom-9 inset-x-0 flex justify-center">
        <Button asChild variant="ghost" size="sm" className="text-xs text-muted-foreground"><Link to="/admin">Administration</Link></Button>
      </div>
    </main>
  );
}
