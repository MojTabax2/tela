import { create } from 'zustand'
import { AI_INSIGHTS_DEFAULT } from '../firebase/config.ts'

/**
 * "Show how Tela's AI works": off for users (AI stays invisible), on for judges and the
 * demo video. The build flag sets the default; a user's own choice is kept on this device.
 */
const KEY = 'tela.aiInsights'

function initial(): boolean {
  try {
    const saved = localStorage.getItem(KEY)
    if (saved === 'on') return true
    if (saved === 'off') return false
  } catch {
    // storage unavailable (private mode): fall back to the default
  }
  return AI_INSIGHTS_DEFAULT
}

export const useAiInsights = create<{ on: boolean }>(() => ({ on: initial() }))

export function setAiInsights(on: boolean): void {
  try {
    localStorage.setItem(KEY, on ? 'on' : 'off')
  } catch {
    // ignore
  }
  useAiInsights.setState({ on })
}
