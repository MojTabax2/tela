import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import { TEXT_MAX, type NodeTrait } from '@tela/core'
import { runAi } from '../ai/index.ts'
import { structureTraitTask } from '../ai/tasks/structureTrait.ts'

const usDate = (iso: string) => `${iso.slice(5, 7)}/${iso.slice(8, 10)}/${iso.slice(0, 4)}`

/**
 * One-liner traits, typed and added with Enter, then structured privately (likes / dislikes /
 * fact) in the background. The same mechanics as traits on a star.
 */
export function TraitsEditor({
  value,
  onChange,
  personName,
  placeholder,
}: {
  value: NodeTrait[]
  onChange: (next: NodeTrait[] | ((prev: NodeTrait[]) => NodeTrait[])) => void
  personName: string
  placeholder: string
}) {
  const [draft, setDraft] = useState('')
  const add = async () => {
    const text = draft.trim().slice(0, TEXT_MAX)
    if (!text || value.some((t) => t.text === text)) return
    setDraft('')
    onChange((ts) => [...ts, { text, source: 'manual' }])
    try {
      const res = await runAi(structureTraitTask, { personName, trait: text })
      onChange((ts) => ts.map((t) => (t.text === text && !t.sentiment ? { ...t, ...res.data } : t)))
    } catch {
      // Kept as a plain note.
    }
  }
  return (
    <div>
      <div className="flex gap-1.5">
        <input
          className="input"
          value={draft}
          maxLength={TEXT_MAX}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              void add()
            }
          }}
          placeholder={placeholder}
        />
        <button type="button" className="btn btn-ghost" onClick={() => void add()} aria-label="Add trait">
          <Plus size={14} />
        </button>
      </div>
      <ul className="mt-1.5">
        {value.map((t, i) => (
          <li key={`${t.text}-${i}`} className={`flex items-center gap-2 border-b border-dashed border-line py-1 text-[13px] ${t.until ? 'text-ink-3' : ''}`}>
            <span className="w-[62px] flex-none font-mono text-[9.5px] font-bold tracking-[0.1em] text-ink-3 uppercase">{t.sentiment ?? 'note'}</span>
            <span className="flex-1">
              {t.text}
              {t.asOf && <span className="ml-1.5 font-mono text-[10.5px] text-gold">as of {usDate(t.asOf)}</span>}
            </span>
            <button type="button" className="text-ink-3 hover:text-coral" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label={`Remove ${t.text}`}>
              <X size={13} />
            </button>
          </li>
        ))}
      </ul>
    </div>
  )
}
