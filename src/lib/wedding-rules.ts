import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js';
export type GroupState = 'complete' | 'partial' | 'outstanding';
export function groupState(eligible: { guest_id: string; event_id: string }[], responses: { guest_id: string; event_id: string; attending: boolean | null }[], slots: { state: string }[]): GroupState {
  const answered = eligible.filter(e => responses.some(r => r.guest_id === e.guest_id && r.event_id === e.event_id && r.attending !== null)).length + slots.filter(s => s.state !== 'unanswered').length;
  const total = eligible.length + slots.length;
  return total > 0 && answered === total ? 'complete' : answered > 0 ? 'partial' : 'outstanding';
}
export function normalizeContact(channel: string, value: string, country: CountryCode = 'FR') {
  if (channel === 'email') {
    const email = value.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Adresse e-mail invalide.');
    return email;
  }
  const phone = parsePhoneNumberFromString(value, country);
  if (!phone?.isValid()) throw new Error('Numéro international invalide.');
  return phone.number;
}
export function uniqueDestinations<T extends { channel: string; destination: string }>(rows: T[]): T[] {
  return [...new Map(rows.map(row => [`${row.channel}:${row.destination.toLowerCase()}`, row])).values()];
}
export const photoLimit = 15 * 1024 * 1024;
export function allowedPhoto(type: string, size: number) { return ['image/jpeg','image/png','image/webp'].includes(type) && size > 0 && size <= photoLimit; }
export function guestText(value: unknown, locale: string, fallback = 'fr') {
  if (!value || typeof value !== 'object') return '';
  const local = Reflect.get(value, locale);
  const defaultValue = Reflect.get(value, fallback);
  return typeof local === 'string' && local ? local : typeof defaultValue === 'string' ? defaultValue : '';
}
export function calendarFile(event: { id: string; starts_at: string | null; name: unknown; venue: unknown }, locale: string) {
  if (!event.starts_at) return '';
  const date = (v: Date) => v.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const escape = (v: string) => v.replace(/\\/g,'\\\\').replace(/\n/g,'\\n').replace(/,/g,'\\,').replace(/;/g,'\\;');
  return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Invitation privee//Wedding//FR','BEGIN:VEVENT',`UID:${event.id}@wedding`, `DTSTAMP:${date(new Date())}`,`DTSTART:${date(new Date(event.starts_at))}`,`SUMMARY:${escape(guestText(event.name,locale))}`,`LOCATION:${escape(guestText(event.venue,locale))}`,'END:VEVENT','END:VCALENDAR',''].join('\r\n');
}
export function downloadText(name: string, text: string, type = 'text/plain') {
  const url = URL.createObjectURL(new Blob([text],{type})); const a=document.createElement('a'); a.href=url;a.download=name;a.click();URL.revokeObjectURL(url);
}
