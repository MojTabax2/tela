import { useEffect } from 'react'
import { useDeviceModel } from '../ai/deviceModel.ts'

const STATUS_TEXT: Record<string, string> = {
  checking: 'Checking this browser…',
  unsupported:
    'This browser has no on-device model. Use Chrome desktop 139+ with chrome://flags/#prompt-api-for-gemini-nano-multimodal-input enabled. Until then, private tasks use the cloud with names and contacts removed.',
  unavailable: 'This device can’t run the on-device model. Private tasks use the cloud with names and contacts removed.',
  downloadable: 'The private on-device model isn’t downloaded yet.',
  downloading: 'Downloading the on-device model…',
  available: 'Private on-device AI is ready. Your notes about people stay on this device.',
  error: 'Something went wrong with the on-device model.',
}

/** The "Enable private on-device AI" step. The download must start from a click. */
export function DeviceModelCard() {
  const { status, progress, error, check, enable } = useDeviceModel()

  useEffect(() => {
    void check()
  }, [check])

  return (
    <section className="rounded-lg border border-zinc-800 p-4">
      <h2 className="mb-1 font-semibold">Private on-device AI</h2>
      <p className="text-sm text-zinc-400">{STATUS_TEXT[status] ?? status}</p>
      {status === 'downloading' && (
        <progress className="mt-2 w-full" max={1} value={progress} aria-label="Download progress" />
      )}
      {(status === 'downloadable' || status === 'error') && (
        <button
          className="mt-3 rounded bg-emerald-600 px-3 py-1.5 text-sm font-medium hover:bg-emerald-500"
          onClick={() => void enable()}
        >
          Enable private on-device AI
        </button>
      )}
      {error && <p className="mt-2 text-xs text-red-400">{error}</p>}
    </section>
  )
}
