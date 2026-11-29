import { useState, type ChangeEvent } from 'react'
import { Network, Upload } from 'lucide-react'
import { useMyData } from '../../data/myData.ts'
import { useDb, useSession } from '../../data/session.ts'
import { importLinkedIn, parseConnectionsCsv, type LinkedInRow } from './importLinkedIn.ts'

/**
 * LinkedIn import (Connections.csv from LinkedIn's "Get a copy of your data"). Read in the
 * browser; people already on your map get their LinkedIn and email, everyone else waits under
 * your LinkedIn star until you rate them.
 */
export function LinkedInImport() {
  const db = useDb()
  const uid = useSession((s) => s.user?.uid)
  const nodes = useMyData((s) => s.nodes)
  const [rows, setRows] = useState<LinkedInRow[] | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const imported = nodes.filter((s) => s.node.source === 'linkedin').length

  const pick = async (e: ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0]
    if (!f) return
    const parsed = parseConnectionsCsv(await f.text())
    setRows(parsed)
    setNote(parsed.length ? null : "That doesn't look like LinkedIn's Connections.csv.")
  }

  const run = async () => {
    if (!uid || !rows?.length) return
    setBusy(true)
    try {
      const r = await importLinkedIn(db, uid, nodes, rows, (done) => setNote(`Saving… ${done}`))
      setNote(`Done: ${r.added} added under your LinkedIn star${r.merged ? `, ${r.merged} people already on your map updated` : ''}.`)
      setRows(null)
    } catch (err) {
      setNote(err instanceof Error ? err.message : 'Import failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card p-5">
      <p className="hud-label flex items-center gap-1.5">
        <Network size={12} /> Import LinkedIn
      </p>
      <p className="mt-1 text-[12.5px] text-ink-3">
        On LinkedIn: Settings → Data privacy → Get a copy of your data → Connections. Then choose the Connections.csv here. It's read in your browser.
        {imported > 0 && ` ${imported} imported so far.`}
      </p>
      <label className="btn btn-sm mt-3 cursor-pointer">
        <Upload size={12} /> Choose Connections.csv
        <input type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => void pick(e)} />
      </label>
      {rows && rows.length > 0 && (
        <div className="mt-3 flex items-center gap-2 text-[12.5px]">
          <span className="text-ink-2">{rows.length} connections found.</span>
          <button className="btn btn-primary btn-sm" disabled={busy} onClick={() => void run()}>
            {busy ? 'Importing…' : 'Import'}
          </button>
        </div>
      )}
      {note && <p className="mt-2 text-[12px] text-ink-2">{note}</p>}
    </section>
  )
}
