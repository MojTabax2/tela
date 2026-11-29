/** Placeholder for screens built in later gates. */
export function Placeholder({ title, gate }: { title: string; gate: string }) {
  return (
    <section className="mx-auto max-w-2xl px-6 py-12">
      <p className="hud-label">{gate === 'never' ? 'Lost in space' : `Arrives in ${gate}`}</p>
      <h1 className="mt-2 text-2xl font-semibold">{title}</h1>
    </section>
  )
}
