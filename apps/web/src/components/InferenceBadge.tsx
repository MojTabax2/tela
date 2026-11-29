import { Cloud, Cpu } from 'lucide-react'
import type { InferenceSource } from '@tela/core'
import { useAiInsights } from '../ai/insights.ts'
import type { Route } from '../ai/models.ts'

/**
 * Where an AI answer was produced: on this device, or in the cloud (redacted / grounded).
 * Rendered only when Me → "Show how Tela's AI works" is on; users otherwise never see AI plumbing.
 */
export function InferenceBadge({ source, route }: { source: InferenceSource | null; route: Route }) {
  const on = useAiInsights((s) => s.on)
  if (!on) return null
  const onDevice = source === 'on_device'
  const label = onDevice
    ? 'On-device'
    : route === 'cloud'
      ? 'Cloud · redacted'
      : route === 'grounded'
        ? 'Cloud · search'
        : source === 'in_cloud'
          ? 'Cloud'
          : 'Unknown'
  return <AiChip where={onDevice ? 'device' : 'cloud'} label={label} />
}

export function AiChip({ where, label }: { where: 'device' | 'cloud'; label?: string }) {
  const device = where === 'device'
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 font-mono text-[9.5px] font-bold tracking-[0.1em] uppercase whitespace-nowrap ${
        device ? 'border-device/40 bg-device/5 text-device' : 'border-cloud/40 bg-cloud/5 text-cloud'
      }`}
      title={device ? 'Ran privately on this device' : 'Ran in the cloud'}
    >
      {device ? <Cpu size={11} /> : <Cloud size={11} />}
      {label ?? (device ? 'On-device' : 'Cloud')}
    </span>
  )
}
