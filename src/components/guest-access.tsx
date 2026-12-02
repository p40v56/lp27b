import { useState,type FormEvent } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { useQueryClient } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog,DialogContent,DialogTitle,DialogDescription,DialogTrigger } from '@/components/ui/dialog';
import { requestGuestCode } from '@/lib/wedding.functions';
import { weddingCopy,localeDirection,type WeddingLocale } from '@/lib/wedding-copy';
import { supabase } from '@/integrations/supabase/client';
export function GuestAccess({locale}:{locale:WeddingLocale}) {
 const copy=weddingCopy[locale],send=useServerFn(requestGuestCode),cache=useQueryClient(),navigate=useNavigate();
 const [email,setEmail]=useState(''),[code,setCode]=useState(''),[sent,setSent]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
 async function request(){const address=email.trim().toLowerCase();const result=await send({data:{email:address}});if(result.status==='setup_required'){setMessage(copy.pending);return;}setEmail(address);setSent(true);setCode('');setMessage(copy.sent);}
 async function resend(){setBusy(true);setMessage('');try{await request();}catch{setMessage(copy.pending);}finally{setBusy(false);}}
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setMessage('');try{if(!sent){await request();}else{const {error}=await supabase.auth.verifyOtp({email,token:code.trim(),type:'magiclink'});if(error)throw new Error(copy.invalid);localStorage.removeItem('wedding-seating');cache.removeQueries({queryKey:['guest-invitation']});await cache.invalidateQueries();await navigate({to:'/invitation'});}}catch(e){setMessage(e instanceof Error?e.message:copy.pending);}finally{setBusy(false);}}
 return <Dialog onOpenChange={()=>{setSent(false);setCode('');setMessage('');}}><DialogTrigger asChild><Button variant="ghost" className="invitation-entry"><span className="entry-key" aria-hidden="true">⌁</span>{copy.signIn}<span aria-hidden="true">↗</span></Button></DialogTrigger><DialogContent className="max-w-md p-8" dir={localeDirection(locale)}><DialogTitle className="font-display text-3xl">{copy.title}</DialogTitle><DialogDescription>{copy.description}</DialogDescription><form onSubmit={submit} className="mt-3 space-y-5"><label className="grid gap-2 text-sm">{copy.email}<Input type="email" value={email} onChange={e=>setEmail(e.target.value)} disabled={sent} required autoComplete="email" dir="ltr"/></label>{sent&&<label className="grid gap-2 text-sm">{copy.code}<Input inputMode="numeric" pattern="[0-9]{6,8}" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} required dir="ltr"/></label>}<Button disabled={busy} className="h-12 w-full">{sent?copy.open:copy.send} →</Button>{sent&&<div className="flex flex-wrap justify-between gap-2"><Button type="button" variant="link" disabled={busy} onClick={resend}>{copy.resend}</Button><Button type="button" variant="link" disabled={busy} onClick={()=>{setSent(false);setCode('');setMessage('');}}>{copy.changeEmail}</Button></div>}{message&&<p role="status" className="text-sm text-muted-foreground">{message}</p>}</form></DialogContent></Dialog>;
}
