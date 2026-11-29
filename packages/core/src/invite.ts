import { formatPhone } from "./validate.ts";

/**
 * "Invite to Tela" for someone on your map who isn't on Tela yet. Each channel opens the
 * person's own contact with a ready message. Where the platform can't prefill a message
 * (most social DMs), the app copies the message first and opens their profile or DM page.
 */
export interface InviteChannel {
  id: string;
  label: string;
  href: string;
  /** The link carries the message itself; otherwise copy it to the clipboard first. */
  prefilled: boolean;
  /** Email, SMS and calls reach the address itself; socials open a page on another site. */
  kind: "email" | "sms" | "whatsapp" | "social" | "call";
}

export interface InviteInput {
  /** Their first name (or the place's name). */
  name: string;
  /** Your first name, to sign the message. */
  from: string;
  /** Link to Tela. */
  url: string;
  emails?: readonly string[];
  /** E.164 numbers. */
  phones?: readonly string[];
  socials?: ReadonlyArray<{ platform: string; handle: string }>;
  isPlace?: boolean;
}

export function inviteMessage(i: Pick<InviteInput, "name" | "from" | "url" | "isPlace">): { subject: string; body: string } {
  const hi = i.isPlace ? "Hi" : `Hey ${i.name}`;
  return {
    subject: `${i.from} invited you to Tela`,
    body:
      `${hi}, I think you should join Tela. It's a private map of the people who matter to you, ` +
      `and it finds the warmest chain of introductions to anyone. ` +
      `${i.isPlace ? "You're" : "You're already"} on mine, and it works better when we're connected: ${i.url}\n\n${i.from}`,
  };
}

const enc = encodeURIComponent;

/** Profile or DM pages per platform (none of these accept a prefilled message from a link). */
const SOCIAL_URL: Record<string, (h: string) => string> = {
  instagram: (h) => `https://ig.me/m/${h}`,
  linkedin: (h) => `https://www.linkedin.com/in/${h}`,
  x: (h) => `https://x.com/${h}`,
  bluesky: (h) => `https://bsky.app/profile/${h}`,
  github: (h) => `https://github.com/${h}`,
  tiktok: (h) => `https://www.tiktok.com/@${h}`,
};

export interface MessageInput {
  emails?: readonly string[];
  /** E.164 numbers. */
  phones?: readonly string[];
  socials?: ReadonlyArray<{ platform: string; handle: string }>;
  subject?: string;
  /** The message, prefilled where the channel allows it; omit for plain contact links. */
  body?: string;
  /** Add a "Call" link per phone number. */
  call?: boolean;
}

/** Every way to reach someone from their contact details: email, call, text, WhatsApp, socials. */
export function messageChannels(i: MessageInput): InviteChannel[] {
  const out: InviteChannel[] = [];
  const body = i.body?.trim() || undefined;
  for (const e of i.emails ?? []) {
    const q = [i.subject ? `subject=${enc(i.subject)}` : "", body ? `body=${enc(body)}` : ""].filter(Boolean).join("&");
    out.push({ id: `email:${e}`, label: `Email ${e}`, href: `mailto:${e}${q ? `?${q}` : ""}`, prefilled: !!body, kind: "email" });
  }
  for (const p of i.phones ?? []) {
    if (i.call) out.push({ id: `call:${p}`, label: `Call ${formatPhone(p)}`, href: `tel:${p}`, prefilled: false, kind: "call" });
    // "?&body=" works on both iOS and Android.
    out.push({ id: `sms:${p}`, label: `Text ${formatPhone(p)}`, href: `sms:${p}${body ? `?&body=${enc(body)}` : ""}`, prefilled: !!body, kind: "sms" });
    out.push({ id: `wa:${p}`, label: `WhatsApp ${formatPhone(p)}`, href: `https://wa.me/${p.replace(/\D/g, "")}${body ? `?text=${enc(body)}` : ""}`, prefilled: !!body, kind: "whatsapp" });
  }
  for (const s of i.socials ?? []) {
    const make = SOCIAL_URL[s.platform.trim().toLowerCase()];
    if (!make || !s.handle) continue;
    const h = enc(s.handle.replace(/^@/, ""));
    out.push({ id: `social:${s.platform}:${s.handle}`, label: `${s.platform} @${s.handle.replace(/^@/, "")}`, href: make(h), prefilled: false, kind: "social" });
  }
  return out;
}

export function inviteChannels(i: InviteInput): InviteChannel[] {
  const { subject, body } = inviteMessage(i);
  return messageChannels({ ...i, subject, body });
}
