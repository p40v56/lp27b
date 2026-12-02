import { ArrowDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { invitationDesignCopy } from '@/lib/invitation-design-copy';
import type { InvitationData } from '@/lib/wedding.functions';
import type { WeddingLocale } from '@/lib/wedding-copy';
export function PrivatePostcard({data,locale,onReply}:{data:InvitationData;locale:WeddingLocale;onReply:()=>void}){const c=invitationDesignCopy[locale];return <section className="private-postcard-stage"><div className="private-postcard"><img src={data.postcardUrl} alt="" className="private-chateau"/><p className="postcard-greeting">{c.dear} <span>{data.group.display_name}</span></p><h1 className="postcard-date-title">{c.saveDate}</h1><span className="postcard-rule"/><p className="postcard-small">{c.weddingOf}</p><p className="postcard-couple">Léa &amp; Philippe</p><p className="postcard-date">{c.date}</p><p className="postcard-venue">{c.venue}</p><span className="postcard-rule"/><p className="postcard-deadline">{c.deadline}</p><Button variant="link" className="postcard-rsvp" onClick={onReply}>{c.rsvp}<ArrowDown className="size-4"/></Button><p className="postcard-follow">{c.follow}</p></div></section>;}
