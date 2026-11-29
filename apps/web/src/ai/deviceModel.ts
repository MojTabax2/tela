import { create } from 'zustand'
import { DEVICE_CREATE_OPTIONS, getModel } from './models.ts'

export type DeviceStatus =
  | 'checking'
  | 'unsupported' // browser has no Prompt API (not Chrome desktop 139+, or flag off)
  | LanguageModelAvailability
  | 'error'

interface DeviceModelState {
  status: DeviceStatus
  /** Download progress 0–1 while status is "downloading". */
  progress: number
  error: string | null
  check(): Promise<DeviceStatus>
  /** Must be called from a user gesture (a click): Chrome only downloads the model then. */
  enable(): Promise<void>
}

const WARMUP_SPEC = { id: 'device-warmup' }

export const useDeviceModel = create<DeviceModelState>((set, get) => ({
  status: 'checking',
  progress: 0,
  error: null,

  async check() {
    const lm = globalThis.LanguageModel
    if (!lm) {
      set({ status: 'unsupported' })
      return 'unsupported'
    }
    try {
      const status = await lm.availability(DEVICE_CREATE_OPTIONS)
      set({ status, error: null })
      return status
    } catch (error) {
      set({ status: 'error', error: error instanceof Error ? error.message : String(error) })
      return 'error'
    }
  },

  async enable() {
    set({ status: 'downloading', progress: 0, error: null })
    try {
      await getModel(WARMUP_SPEC, 'hybrid').initializeDeviceModel((progress) => set({ progress }))
      await get().check()
    } catch (error) {
      set({ status: 'error', error: error instanceof Error ? error.message : String(error) })
    }
  },
}))

/**
 * Starts the one-time on-device model download quietly after the user's first click or key
 * press anywhere in the app (Chrome only downloads it from a user gesture). Until it's ready,
 * private tasks use the cloud with names and contacts removed, so nothing waits on it.
 */
export function autoEnableDeviceModel(): () => void {
  if (typeof window === 'undefined' || !globalThis.LanguageModel) return () => {}
  const handler = () => {
    off()
    const { status, check, enable } = useDeviceModel.getState()
    const go = (s: DeviceStatus) => {
      if (s === 'downloadable') void enable()
    }
    if (status === 'checking') void check().then(go)
    else go(status)
  }
  const off = () => {
    window.removeEventListener('pointerdown', handler, true)
    window.removeEventListener('keydown', handler, true)
  }
  window.addEventListener('pointerdown', handler, true)
  window.addEventListener('keydown', handler, true)
  return off
}

/** True only when the on-device model can answer right now (no download needed). */
export async function deviceReady(): Promise<boolean> {
  const state = useDeviceModel.getState()
  if (state.status === 'available') return true
  if (state.status === 'unsupported') return false
  return (await state.check()) === 'available'
}
