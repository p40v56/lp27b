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
 async function submit(e:FormEvent){e.preventDefault();setBusy(true);setMessage('');try{if(!sent){const result=await send({data:{email}});if(result.status==='setup_required'){setMessage(copy.pending);return;}setSent(true);}else{const {error}=await supabase.auth.verifyOtp({email,token:code,type:'magiclink'});if(error)throw new Error(locale==='fr'?'Ce code est incorrect ou expiré.':'Invalid or expired code.');await cache.invalidateQueries();await navigate({to:'/invitation'});}}catch(e){setMessage(e instanceof Error?e.message:copy.pending);}finally{setBusy(false);}}
 return <Dialog onOpenChange={()=>{setSent(false);setCode('');setMessage('');}}><DialogTrigger asChild><Button variant="ghost" className="invitation-entry"><span className="entry-key" aria-hidden="true">⌁</span>{copy.signIn}<span aria-hidden="true">↗</span></Button></DialogTrigger><DialogContent className="max-w-md p-8" dir={localeDirection(locale)}><DialogTitle className="font-display text-3xl">{copy.title}</DialogTitle><DialogDescription>{copy.description}</DialogDescription><form onSubmit={submit} className="mt-3 space-y-5"><label className="grid gap-2 text-sm">{copy.email}<Input type="email" value={email} onChange={e=>setEmail(e.target.value)} disabled={sent} required autoComplete="email" dir="ltr"/></label>{sent&&<label className="grid gap-2 text-sm">{locale==='fr'?'Code reçu par e-mail':'Email code'}<Input inputMode="numeric" autoComplete="one-time-code" value={code} onChange={e=>setCode(e.target.value)} required/></label>}<Button disabled={busy} className="h-12 w-full">{sent?(locale==='fr'?'Ouvrir mon invitation':'Open my invitation'):copy.send} →</Button>{message&&<p role="status" className="text-sm text-muted-foreground">{message}</p>}</form></DialogContent></Dialog>;
}
