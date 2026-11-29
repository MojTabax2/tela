import { useEffect } from 'react'
import { Cpu } from 'lucide-react'
import { useDeviceModel } from '../ai/deviceModel.ts'

const STATUS_TEXT: Record<string, string> = {
  checking: 'Checking this browser…',
  unsupported:
    'This browser has no on-device model (Chrome desktop 139+ has one). Private tasks use the cloud with names and contacts removed first.',
  unavailable: 'This device can’t run the on-device model. Private tasks use the cloud with names and contacts removed first.',
  downloadable: 'Download Gemini Nano once and your notes about people never leave this device.',
  downloading: 'Downloading the on-device model…',
  available: 'Private on-device AI is ready. Your notes about people stay on this device.',
  error: 'Something went wrong with the on-device model.',
}

/** The "Enable private on-device AI" step. Chrome only downloads the model from a click. */
export function DeviceModelCard({ compact = false }: { compact?: boolean }) {
  const { status, progress, error, check, enable } = useDeviceModel()

  useEffect(() => {
    void check()
  }, [check])

  const ready = status === 'available'
  return (
    <section className={`card ${compact ? 'p-3' : 'p-4'}`}>
      <div className="flex items-center gap-2">
        <Cpu size={15} className={ready ? 'text-device' : 'text-ink-3'} />
        <h2 className="text-[13px] font-semibold">Private on-device AI</h2>
        {ready && <span className="ml-auto font-mono text-[10px] font-bold tracking-[0.1em] text-device">READY</span>}
      </div>
      <p className="mt-1 text-[12.5px] text-ink-2">{STATUS_TEXT[status] ?? status}</p>
      {status === 'downloading' && (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-line">
          <div className="h-full bg-device transition-[width]" style={{ width: `${Math.round(progress * 100)}%` }} />
        </div>
      )}
      {(status === 'downloadable' || status === 'error') && (
        <button className="btn btn-sm mt-3 border-device/40 bg-device/10 text-device" onClick={() => void enable()}>
          <Cpu size={12} /> Enable private on-device AI
        </button>
      )}
      {error && <p className="mt-2 text-xs text-coral">{error}</p>}
    </section>
  )
}
