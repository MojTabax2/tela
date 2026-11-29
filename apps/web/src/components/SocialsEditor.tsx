import { Plus, X } from 'lucide-react'
import { checkSocial, SOCIAL_PLATFORMS, type Social } from '@tela/core'

/** Rows of platform + handle. Accepts @handles or pasted profile links, normalized on blur. */
export function SocialsEditor({
  value,
  onChange,
  max = 6,
  showErrors = false,
  addLabel = 'Add a social handle',
}: {
  value: Social[]
  onChange: (next: Social[]) => void
  max?: number
  /** Show errors on untouched rows too (after a submit attempt). */
  showErrors?: boolean
  addLabel?: string
}) {
  const set = (i: number, patch: Partial<Social>) => onChange(value.map((s, j) => (j === i ? { ...s, ...patch } : s)))
  return (
    <div className="space-y-2">
      {value.map((s, i) => {
        const check = s.handle.trim() ? checkSocial(s.platform, s.handle) : null
        const error = check && !check.ok && (showErrors || s.handle.length > 2) ? check.error : null
        return (
          <div key={i}>
            <div className="grid grid-cols-[120px_1fr_auto] gap-2">
              <select className="input" value={s.platform} onChange={(e) => set(i, { platform: e.target.value })} aria-label="Platform">
                {SOCIAL_PLATFORMS.map((p) => (
                  <option key={p}>{p}</option>
                ))}
              </select>
              <input
                className="input"
                value={s.handle}
                placeholder={s.platform === 'LinkedIn' ? 'linkedin.com/in/… or handle' : '@handle or profile link'}
                aria-invalid={!!error}
                onChange={(e) => set(i, { handle: e.target.value })}
                onBlur={() => {
                  const c = s.handle.trim() ? checkSocial(s.platform, s.handle) : null
                  if (c?.ok && c.value !== s.handle) set(i, { handle: c.value })
                }}
              />
              <button type="button" className="btn btn-ghost" onClick={() => onChange(value.filter((_, j) => j !== i))} aria-label="Remove">
                <X size={13} />
              </button>
            </div>
            {error && <p className="mt-1 text-[12px] text-coral">{error}</p>}
          </div>
        )
      })}
      {value.length < max && (
        <button
          type="button"
          className="btn btn-ghost btn-sm"
          onClick={() => onChange([...value, { platform: value.some((s) => s.platform === 'Instagram') ? 'LinkedIn' : 'Instagram', handle: '' }])}
        >
          <Plus size={12} /> {addLabel}
        </button>
      )}
    </div>
  )
}
