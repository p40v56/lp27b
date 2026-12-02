import { useState,type FormEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { Check,Music2,Plus,Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Dialog,DialogContent,DialogTitle,DialogDescription } from '@/components/ui/dialog';
import { Field,Choice } from './wedding-fields';
import { guestCopy } from '@/lib/guest-copy';
import { invitationDesignCopy } from '@/lib/invitation-design-copy';
import { guestText } from '@/lib/wedding-rules';
import { saveGuestResponse,savePlusOne,updateGuestDetails,type InvitationData } from '@/lib/wedding.functions';
import type { WeddingLocale } from '@/lib/wedding-copy';

type Guest=InvitationData['guests'][number];
type Event=InvitationData['events'][number];
export function Reply({guest,event,data,locale}:{guest:Guest;event:Event;data:InvitationData;locale:WeddingLocale}) {
 const copy=guestCopy[locale], cache=useQueryClient(), save=useServerFn(saveGuestResponse);
 const old=data.responses.find(r=>r.guest_id===guest.id&&r.event_id===event.id);
 const [attending,setAttending]=useState<boolean|null>(old?.attending??null);
 const [meal,setMeal]=useState(old?.meal??''),[dietary,setDietary]=useState(old?.dietary??''),[name,setName]=useState(old?.corrected_name??'');
 const [version,setVersion]=useState(old?.version??0),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 const [conflict,setConflict]=useState<{version:number;attending:boolean;meal:string;dietary:string;corrected_name:string}|null>(null);
 async function submit(e?:FormEvent,override?:number) {
   e?.preventDefault();if(attending===null)return;setBusy(true);setMessage('');
   try {
     const result=await save({data:{guestId:guest.id,eventId:event.id,attending,meal:attending?meal:'',dietary:attending?dietary:'',name,version:override??version}});
     const obj=result && typeof result==='object'&&!Array.isArray(result)?result:{};
     const current=obj['current'];
     if(obj['conflict'] && current && typeof current==='object'&&!Array.isArray(current)) {setConflict({version:Number(current['version']),attending:current['attending']===true,meal:String(current['meal']??''),dietary:String(current['dietary']??''),corrected_name:String(current['corrected_name']??'')});return;}
     if(current&&typeof current==='object'&&!Array.isArray(current))setVersion(Number(current['version']));
     setConflict(null);setMessage(copy.saved);await cache.invalidateQueries({queryKey:['guest-invitation']});
   } catch(error){setMessage(error instanceof Error?error.message:copy.error);}finally{setBusy(false);}
 }
 return <article className="border-b py-8">
  <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3"><h3 className="font-display text-3xl">{guest.name}</h3><span className="text-sm text-muted-foreground">{guestText(event.name,locale)}</span></div>
  <form onSubmit={submit} className="space-y-5">
   <div className="flex flex-wrap gap-3"><Button type="button" variant={attending===true?'default':'outline'} aria-pressed={attending===true} onClick={()=>setAttending(true)}><Check/>{copy.attending}</Button><Button type="button" variant={attending===false?'default':'outline'} aria-pressed={attending===false} onClick={()=>setAttending(false)}>{copy.absent}</Button></div>
   {attending&&<><SongPicker guestId={guest.id} data={data} locale={locale}/><div className="grid gap-5 sm:grid-cols-2"><Field label={copy.meal}><Input aria-label={`${copy.meal} — ${guest.name}`} value={meal} onChange={e=>setMeal(e.target.value)} maxLength={200}/></Field><Field label={copy.dietary}><Textarea aria-label={`${copy.dietary} — ${guest.name}`} value={dietary} onChange={e=>setDietary(e.target.value)} maxLength={1000}/></Field></div></>}
   <Field label={copy.correction}><Input value={name} onChange={e=>setName(e.target.value)} maxLength={200}/></Field>
   <Button type="submit" disabled={attending===null||busy}>{busy?copy.pending:copy.save}</Button>
   {message&&<p role="status" className="text-sm text-muted-foreground">{message}</p>}
  </form>
  <Dialog open={!!conflict} onOpenChange={open=>{if(!open)setConflict(null);}}><DialogContent><DialogTitle>{copy.conflict}</DialogTitle><DialogDescription>{guest.name} · {guestText(event.name,locale)}</DialogDescription><div className="grid gap-5 sm:grid-cols-2"><div><h4 className="font-medium">{copy.current}</h4><p>{conflict?.attending?copy.yes:copy.no}</p><p>{conflict?.meal}</p><p>{conflict?.dietary}</p></div><div><h4 className="font-medium">{copy.mine}</h4><p>{attending?copy.yes:copy.no}</p><p>{meal}</p><p>{dietary}</p></div></div><Button onClick={()=>submit(undefined,conflict?.version)} disabled={busy}>{copy.keepMine}</Button><Button variant="outline" onClick={()=>{if(conflict){setAttending(conflict.attending);setMeal(conflict.meal);setDietary(conflict.dietary);setName(conflict.corrected_name);setVersion(conflict.version);}setConflict(null);}}>{copy.keepCurrent}</Button></DialogContent></Dialog>
 </article>;
}
export function SongPicker({guestId,data,locale}:{guestId:string;data:InvitationData;locale:WeddingLocale}) {
 const copy=guestCopy[locale], update=useServerFn(updateGuestDetails),cache=useQueryClient();
 const [trackUrl,setTrackUrl]=useState('');
  const design=invitationDesignCopy[locale];
  const [title,setTitle]=useState(''),[artist,setArtist]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 async function add(){if(!title.trim())return;setBusy(true);setError('');try{await update({data:{kind:'song',groupId:data.group.id,guestId,title,artist,...(trackUrl.trim()?{trackUrl:trackUrl.trim()}:{})}});setTrackUrl('');setTitle('');setArtist('');await cache.invalidateQueries({queryKey:['guest-invitation']});}catch(e){setError(e instanceof Error?e.message:copy.error);}finally{setBusy(false);}}
 async function remove(id:string){try{await update({data:{kind:'removeSong',groupId:data.group.id,id}});await cache.invalidateQueries({queryKey:['guest-invitation']});}catch(e){setError(e instanceof Error?e.message:copy.error);}}
 return <div className="space-y-3 border-l-2 border-stationery-gold pl-5"><div className="flex flex-wrap items-center justify-between gap-3"><p className="font-display text-xl">{copy.song}</p><Button type="button" asChild variant="outline" size="sm"><a href={`https://open.spotify.com/search/${encodeURIComponent([title,artist].filter(Boolean).join(" ")||"wedding")}`} target="_blank" rel="noopener noreferrer"><Music2/>{design.spotify}</a></Button></div><div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]"><Input maxLength={200} placeholder={copy.title} aria-label={copy.title} value={title} onChange={e=>setTitle(e.target.value)}/><Input maxLength={200} placeholder={copy.artist} aria-label={copy.artist} value={artist} onChange={e=>setArtist(e.target.value)}/><Button type="button" variant="outline" disabled={!title.trim()||busy} onClick={add}><Plus/>{copy.add}</Button></div><Input type="url" maxLength={500} placeholder={design.spotifyLink} aria-label={design.spotifyLink} value={trackUrl} onChange={e=>setTrackUrl(e.target.value)}/>{data.songs.filter(s=>s.guest_id===guestId).map(s=><div key={s.id} className="flex items-center justify-between gap-3"><span className="flex items-center gap-2 text-sm"><Music2 className="size-4"/>{s.track_url?<a href={s.track_url} target="_blank" rel="noopener noreferrer" className="underline underline-offset-4">{s.title} · {s.artist}</a>:<>{s.title} · {s.artist}</>}</span><Button type="button" variant="ghost" size="icon" aria-label={`${copy.remove} ${s.title}`} title={copy.remove} onClick={()=>remove(s.id)}><Trash2/></Button></div>)}{error&&<p role="alert" className="text-sm text-destructive">{error}</p>}</div>;
}
export function PlusOne({slot,data,locale}:{slot:InvitationData['slots'][number];data:InvitationData;locale:WeddingLocale}) {
 const copy=guestCopy[locale], save=useServerFn(savePlusOne),cache=useQueryClient();
 const [name,setName]=useState(data.guests.find(g=>g.id===slot.guest_id)?.name??''),[declined,setDeclined]=useState(slot.state==='declined'),[message,setMessage]=useState(''),[busy,setBusy]=useState(false);
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);try{const result=await save({data:{id:slot.id,name,declined,version:slot.version}});const obj=result&&typeof result==='object'&&!Array.isArray(result)?result:{};setMessage(obj['conflict']?copy.conflict:copy.saved);await cache.invalidateQueries({queryKey:['guest-invitation']});}catch(e){setMessage(e instanceof Error?e.message:copy.error);}finally{setBusy(false);}}
 return <form onSubmit={submit} className="space-y-4 border-b py-7"><h3 className="font-display text-2xl">{copy.plusOne} · {slot.slot}</h3><Choice value={declined?'declined':'registered'} onChange={v=>setDeclined(v==='declined')} label={copy.plusOne} options={[{value:'registered',label:copy.name},{value:'declined',label:copy.unused}]}/>{!declined&&<Input aria-label={copy.name} value={name} onChange={e=>setName(e.target.value)} required/>}<Button disabled={busy}>{copy.save}</Button>{message&&<p role="status" className="text-sm">{message}</p>}</form>;
}
