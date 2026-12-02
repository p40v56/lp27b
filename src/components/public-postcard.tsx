import { Link } from '@tanstack/react-router';
import { useState } from 'react';
import { Button } from '@/components/ui/button';
import { GuestAccess } from './guest-access';
import { localeDirection,type WeddingLocale } from '@/lib/wedding-copy';
import garden from '@/assets/public-garden.asset.json';
export function PublicPostcard() {
 const [locale,setLocale]=useState<WeddingLocale>('fr');
 return <main className="postcard-page" lang={locale==='ar-Latn'?'ar':locale} dir={localeDirection(locale)}><img className="postcard-art" src={garden.url} alt="" fetchPriority="high"/><div className="stationery-frame" aria-hidden="true"/><header className="postcard-header"><nav aria-label="Langue" className="flex items-center gap-1">{([['fr','FR'],['en','EN'],['ar','عربي'],['ar-Latn','3arabi']] as const).map(([value,label])=><Button key={value} variant="ghost" size="sm" onClick={()=>setLocale(value)} aria-pressed={locale===value} className={locale===value?'language-button language-active':'language-button'}>{label}</Button>)}</nav><GuestAccess locale={locale}/></header><div className="postcard-seal" aria-hidden="true"><span className="seal-line"/><span className="seal-ornament">❦</span><span className="seal-line"/></div><div className="absolute inset-x-0 bottom-9 flex justify-center"><Button asChild variant="ghost" size="sm" className="text-xs text-muted-foreground"><Link to="/admin">Administration</Link></Button></div></main>;
}
