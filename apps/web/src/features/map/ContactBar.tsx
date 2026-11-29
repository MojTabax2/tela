import { AtSign, Mail, MessageCircle, MessageSquare, Phone } from 'lucide-react'
import { messageChannels, type PersonNode } from '@tela/core'

const ICON = { call: Phone, sms: MessageSquare, whatsapp: MessageCircle, email: Mail, social: AtSign } as const
const SHORT = { call: 'Call', sms: 'Text', whatsapp: 'WhatsApp', email: 'Email' } as const

/**
 * One tap to reach them: call, text, WhatsApp, email and their socials, straight from your
 * card (useful whether or not they're on Tela).
 */
export function ContactBar({ node }: { node: PersonNode }) {
  const phones = node.contacts.filter((c) => c.kind === 'phone').map((c) => c.value)
  const emails = node.contacts.filter((c) => c.kind === 'email').map((c) => c.value)
  const channels = messageChannels({ phones: phones.slice(0, 1), emails: emails.slice(0, 1), socials: node.socials, call: true })
  if (!channels.length) return null
  return (
    <div className="mt-3 flex flex-wrap gap-1.5" aria-label={`Reach ${node.name}`}>
      {channels.slice(0, 7).map((c) => {
        const Icon = ICON[c.kind]
        const label = c.kind === 'social' ? c.label.split(' ')[0] : SHORT[c.kind]
        const external = c.href.startsWith('http')
        return (
          <a
            key={c.id}
            href={c.href}
            title={c.label}
            target={external ? '_blank' : undefined}
            rel={external ? 'noreferrer noopener' : undefined}
            className="inline-flex items-center gap-1.5 rounded-full border border-line-2 bg-white/[0.03] px-2.5 py-1 text-[11.5px] font-semibold text-ink-2 transition hover:border-gold/60 hover:text-ink"
          >
            <Icon size={12} /> {label}
          </a>
        )
      })}
    </div>
  )
}
