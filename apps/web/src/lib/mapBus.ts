/**
 * Commands for the map from elsewhere in the app (the top-bar search). If the map isn't on
 * screen yet, the command waits for it to mount.
 */
export type MapCommand = { kind: 'search'; id: string }

let pending: MapCommand | null = null
const listeners = new Set<(c: MapCommand) => void>()

export function sendMapCommand(c: MapCommand): void {
  if (listeners.size) listeners.forEach((l) => l(c))
  else pending = c
}

export function takeMapCommand(): MapCommand | null {
  const c = pending
  pending = null
  return c
}

export function onMapCommand(l: (c: MapCommand) => void): () => void {
  listeners.add(l)
  return () => {
    listeners.delete(l)
  }
}
