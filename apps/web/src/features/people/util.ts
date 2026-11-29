import { CONNECTION_TYPES, type ConnectionType } from '@tela/core'

export const asType = (t: string): ConnectionType => ((CONNECTION_TYPES as readonly string[]).includes(t) ? (t as ConnectionType) : 'friend')

export const initials = (name: string) =>
  name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase()
