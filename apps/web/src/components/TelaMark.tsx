/** The Tela mark: a lit octagon (you) with a gold core. Original artwork. */
export function TelaMark({ size = 20, withWord = false }: { size?: number; withWord?: boolean }) {
  return (
    <span className="inline-flex items-center gap-2.5">
      <svg width={size} height={size} viewBox="-12 -12 24 24" aria-hidden>
        <polygon
          points="4.6,-11.1 11.1,-4.6 11.1,4.6 4.6,11.1 -4.6,11.1 -11.1,4.6 -11.1,-4.6 -4.6,-11.1"
          fill="none"
          stroke="#ffd274"
          strokeWidth="1.6"
        />
        <circle r="3.2" fill="#fff0c2" />
      </svg>
      {withWord && <span className="font-mono text-[13px] font-bold tracking-[0.24em]">TELA</span>}
    </span>
  )
}
