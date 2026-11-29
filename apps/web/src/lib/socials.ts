import { checkSocial, type Social } from '@tela/core'

/** Validates every filled row; returns cleaned socials (bare handles) or the first error. */
export function cleanSocials(rows: Social[]): { ok: true; value: Social[] } | { ok: false; error: string } {
  const out: Social[] = []
  for (const s of rows) {
    if (!s.handle.trim()) continue
    const c = checkSocial(s.platform, s.handle)
    if (!c.ok) return { ok: false, error: `${s.platform}: ${c.error}` }
    out.push({ platform: s.platform, handle: c.value })
  }
  return { ok: true, value: out }
}
