import { useState, type ReactNode } from 'react'
import { ChevronDown, Copy, Mail, MessageSquare, Orbit, Send, UserCheck } from 'lucide-react'
import { inviteChannels, inviteMessage, profileNameParts, type InviteChannel } from '@tela/core'
import { useMyData } from '../../data/myData.ts'
import { useSession } from '../../data/session.ts'
import type { StoredNode } from '../../data/repos/nodes.ts'

/**
 * What you can do about someone's Tela profile from their star:
 * - matched ("suggested"): They're on Tela → Connect
 * - faint: request sent
 * - confirmed: see their connections (expand)
 * - not on Tela: invite them through a contact you saved
 */
export function LinkActions({
  stored,
  onConnect,
  onExpand,
  expanded,
  onEdit,
}: {
  stored: StoredNode
  onConnect: () => Promise<string>
  onExpand: () => Promise<void>
  expanded: boolean
  onEdit: () => void
}) {
  const n = stored.node
  const first = n.kind === 'person' ? n.firstName : n.name
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true)
    setNote(null)
    setError(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Something went wrong. Try again.')
    } finally {
      setBusy(false)
    }
  }

  if (n.linkStatus === 'suggested' && n.linkedUid) {
    return (
      <Box tone="gold">
        <p className="text-[13.5px]">
          <b className="text-ink">{first} is on Tela.</b> <span className="text-ink-2">Connect your profiles so Reach and news can use the link.</span>
        </p>
        {n.cap != null && <p className="mt-1 text-[12px] text-coral">Not connected yet: your closeness for {first} is capped at {n.cap} until you are.</p>}
        <button className="btn btn-primary mt-2 w-full justify-center" disabled={busy} onClick={() => void run(async () => setNote(await onConnect()))}>
          <UserCheck size={14} /> {busy ? 'Connecting…' : `Connect with ${first}`}
        </button>
        {error && <p className="mt-1.5 text-[12px] text-coral">{error}</p>}
      </Box>
    )
  }
  if (n.linkStatus === 'faint') {
    return (
      <Box>
        <p className="text-[12.5px] text-ink-2">
          <Send size={12} className="mr-1 inline align-[-1px]" /> Request sent. The link lights up when {first} accepts.
        </p>
        {note && <p className="mt-1.5 text-[12px] text-device">{note}</p>}
      </Box>
    )
  }
  if (n.linkStatus === 'confirmed' && n.linkedUid) {
    return (
      <div className="mb-3">
        <button className="btn btn-sm w-full justify-center" disabled={busy || expanded} onClick={() => void run(onExpand)}>
          <Orbit size={13} /> {expanded ? `Showing ${first}'s connections` : busy ? 'Opening…' : `See ${first}'s connections`}
        </button>
        {note && <p className="mt-1.5 text-[12px] text-device">{note}</p>}
        {error && <p className="mt-1.5 text-[12px] text-coral">{error}</p>}
      </div>
    )
  }
  return <Invite stored={stored} onEdit={onEdit} />
}

function Box({ children, tone }: { children: ReactNode; tone?: 'gold' }) {
  return (
    <div className={`mb-3 rounded-xl p-3 ${tone === 'gold' ? 'border-2 border-gold/60 bg-gold/[0.08] shadow-[0_0_22px_rgba(255,196,90,.16)]' : 'border border-line'}`}>{children}</div>
  )
}

/** "Invite to Tela" through the contacts saved on this star. */
function Invite({ stored, onEdit }: { stored: StoredNode; onEdit: () => void }) {
  const n = stored.node
  const profile = useMyData((s) => s.profile)
  const world = useSession((s) => s.world)
  const [open, setOpen] = useState(false)
  const [copied, setCopied] = useState<string | null>(null)
  const name = n.kind === 'person' ? n.firstName : n.name
  const input = {
    name,
    from: profileNameParts(profile).firstName || 'A friend',
    url: window.location.origin,
    isPlace: n.kind === 'place',
    emails: n.kind === 'person' ? n.contacts.filter((c) => c.kind === 'email').map((c) => c.value) : [],
    phones: n.kind === 'person' ? n.contacts.filter((c) => c.kind === 'phone').map((c) => c.value) : [],
    socials: n.socials,
  }
  const channels = inviteChannels(input)

  if (!channels.length) {
    return (
      <Box>
        <p className="text-[12.5px] text-ink-2">
          {name} isn't on Tela yet. Add an email, phone or social and you can invite {n.kind === 'person' ? 'them' : 'it'} in one tap.
        </p>
        <button className="btn btn-ghost btn-sm mt-2" onClick={onEdit}>
          Add a contact
        </button>
      </Box>
    )
  }

  const go = async (c: InviteChannel) => {
    // Social DMs can't be prefilled: copy the message first, then open their page.
    if (!c.prefilled) {
      await navigator.clipboard.writeText(inviteMessage(input).body).catch(() => undefined)
      setCopied(c.id)
    }
    // The demo world's people are fictional: never open a real stranger's social profile.
    if (world === 'demo' && c.kind === 'social') return
    window.open(c.href, c.kind === 'email' || c.kind === 'sms' ? '_self' : '_blank', 'noopener')
  }

  return (
    <Box>
      <div className="flex items-center justify-between gap-2">
        <p className="text-[12.5px] text-ink-2">
          <b className="text-ink">{name}</b> isn't on Tela yet.
        </p>
        <button className="btn btn-sm flex-none" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
          <Send size={12} /> Invite <ChevronDown size={12} />
        </button>
      </div>
      {open && (
        <ul className="mt-2 space-y-1">
          {channels.map((c) => (
            <li key={c.id}>
              <button className="flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-left text-[12.5px] hover:bg-white/5" onClick={() => void go(c)}>
                {c.kind === 'email' ? <Mail size={13} /> : c.kind === 'social' ? <Copy size={13} /> : <MessageSquare size={13} />}
                <span className="flex-1">{c.label}</span>
                <span className="font-mono text-[10px] text-ink-3">{copied === c.id ? 'message copied' : c.prefilled ? 'ready to send' : 'copies message'}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Box>
  )
}
