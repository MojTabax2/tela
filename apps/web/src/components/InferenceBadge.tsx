import type { InferenceSource } from '@tela/core'
import type { Route } from '../ai/models.ts'

/** Shows where an AI answer was produced. Visual design comes in the Design step. */
export function InferenceBadge({ source, route }: { source: InferenceSource | null; route: Route }) {
  const onDevice = source === 'on_device'
  const label = onDevice
    ? 'On-device'
    : route === 'cloud'
      ? 'Cloud (redacted)'
      : route === 'grounded'
        ? 'Cloud + Search'
        : source === 'in_cloud'
          ? 'Cloud'
          : 'Unknown'
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium ${
        onDevice ? 'bg-emerald-900/60 text-emerald-200' : 'bg-sky-900/60 text-sky-200'
      }`}
      title={onDevice ? 'Ran privately on this device' : 'Ran in the cloud'}
    >
      <span aria-hidden>{onDevice ? '⚡' : '☁'}</span>
      {label}
    </span>
  )
}
