/** Placeholder for screens built in later gates. */
export function Placeholder({ title, gate }: { title: string; gate: string }) {
  return (
    <section className="mx-auto max-w-2xl">
      <h1 className="text-xl font-semibold">{title}</h1>
      <p className="text-sm text-zinc-500">Coming in {gate}.</p>
    </section>
  )
}
