import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { Copy, QrCode, RefreshCw, Share2 } from 'lucide-react'
import { callQr } from '../../data/callables.ts'

/**
 * Your Tela code: whoever scans it is connected with you at once, on both maps. It isn't public:
 * it only shows here, and you can share the link to invite people. "New code" retires the old one.
 */
export function ConnectCode() {
  const [shown, setShown] = useState(false)
  const [token, setToken] = useState<string | null>(null)
  const [svg, setSvg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const link = token ? `${window.location.origin}/c/${token}` : ''

  useEffect(() => {
    if (!link) return
    let live = true
    void QRCode.toString(link, { type: 'svg', margin: 1, errorCorrectionLevel: 'M', color: { dark: '#0b1120', light: '#f5f1e6' } }).then((s) => live && setSvg(s))
    return () => {
      live = false
    }
  }, [link])

  const load = async (rotate = false) => {
    setBusy(true)
    setNote(null)
    try {
      setToken((await callQr({ rotate })).token)
      setShown(true)
      if (rotate) setNote('New code. The old one no longer works.')
    } catch (e) {
      setNote(e instanceof Error ? e.message.replace(/^.*?: /, '') : 'Could not make your code.')
    } finally {
      setBusy(false)
    }
  }

  const share = async () => {
    const data = { title: 'Connect with me on Tela', text: 'Scan or open this to connect with me on Tela.', url: link }
    if (navigator.share) await navigator.share(data).catch(() => undefined)
    else {
      await navigator.clipboard.writeText(link)
      setNote('Link copied.')
    }
  }

  return (
    <section className="card p-5">
      <p className="hud-label">Your Tela code</p>
      <p className="mt-1 text-[12.5px] text-ink-3">Whoever scans it connects with you right away, on both your maps. Only show or send it to people you know.</p>
      {!shown ? (
        <button className="btn mt-3" disabled={busy} onClick={() => void load()}>
          <QrCode size={13} /> {busy ? 'Loading…' : 'Show my code'}
        </button>
      ) : (
        <div className="mt-3">
          {svg && <div className="mx-auto w-[200px] overflow-hidden rounded-xl" dangerouslySetInnerHTML={{ __html: svg }} />}
          <div className="mt-3 flex flex-wrap justify-center gap-1.5">
            <button className="btn btn-sm" onClick={() => void share()}>
              <Share2 size={12} /> Share
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={async () => {
                await navigator.clipboard.writeText(link)
                setNote('Link copied.')
              }}
            >
              <Copy size={12} /> Copy link
            </button>
            <button className="btn btn-ghost btn-sm" disabled={busy} onClick={() => void load(true)}>
              <RefreshCw size={12} /> New code
            </button>
          </div>
        </div>
      )}
      {note && <p className="mt-2 text-center text-[12px] text-ink-2">{note}</p>}
    </section>
  )
}
