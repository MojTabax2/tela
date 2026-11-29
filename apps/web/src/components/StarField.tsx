import { useEffect, useRef } from 'react'
import { paintStars } from '../map/painters.ts'

/** Decorative star-field canvas that fills its positioned parent. */
export function StarField({ density = 2200 }: { density?: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    const draw = () => paintStars(canvas, density)
    draw()
    const ro = new ResizeObserver(draw)
    ro.observe(canvas)
    return () => ro.disconnect()
  }, [density])
  return <canvas ref={ref} aria-hidden className="pointer-events-none absolute inset-0 h-full w-full" />
}
