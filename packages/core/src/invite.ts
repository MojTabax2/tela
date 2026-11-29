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
  /** Email and SMS reach the address itself; socials open a page on another site. */
  kind: "email" | "sms" | "whatsapp" | "social";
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

export function inviteChannels(i: InviteInput): InviteChannel[] {
  const { subject, body } = inviteMessage(i);
  const out: InviteChannel[] = [];
  for (const e of i.emails ?? []) {
    out.push({ id: `email:${e}`, label: `Email ${e}`, href: `mailto:${e}?subject=${enc(subject)}&body=${enc(body)}`, prefilled: true, kind: "email" });
  }
  for (const p of i.phones ?? []) {
    // "?&body=" works on both iOS and Android.
    out.push({ id: `sms:${p}`, label: `Text ${formatPhone(p)}`, href: `sms:${p}?&body=${enc(body)}`, prefilled: true, kind: "sms" });
    out.push({ id: `wa:${p}`, label: `WhatsApp ${formatPhone(p)}`, href: `https://wa.me/${p.replace(/\D/g, "")}?text=${enc(body)}`, prefilled: true, kind: "whatsapp" });
  }
  for (const s of i.socials ?? []) {
    const make = SOCIAL_URL[s.platform.trim().toLowerCase()];
    if (!make || !s.handle) continue;
    const h = enc(s.handle.replace(/^@/, ""));
    out.push({ id: `social:${s.platform}:${s.handle}`, label: `${s.platform} @${s.handle.replace(/^@/, "")}`, href: make(h), prefilled: false, kind: "social" });
  }
  return out;
}
