import type { Rng } from './random.ts'

/**
 * Homage names: one pioneer's first name with ANOTHER pioneer's last name
 * (Grace Hopper + Leslie Lamport → Grace Lamport). Never a pioneer's real full name,
 * never a blocked real person, never a Google founder/executive surname.
 */
export const PIONEERS: ReadonlyArray<readonly [first: string, last: string]> = [
  ['Grace', 'Hopper'], ['Leslie', 'Lamport'], ['Linus', 'Torvalds'], ['Douglas', 'Engelbart'],
  ['Dennis', 'Ritchie'], ['Claude', 'Shannon'], ['Hedy', 'Lamarr'], ['Vint', 'Cerf'],
  ['Ada', 'Lovelace'], ['Margaret', 'Hamilton'], ['Alan', 'Turing'], ['Leonard', 'Kleinrock'],
  ['Barbara', 'Liskov'], ['Ken', 'Thompson'], ['Radia', 'Perlman'], ['Donald', 'Knuth'],
  ['Whitfield', 'Diffie'], ['Frances', 'Allen'], ['Judea', 'Pearl'], ['Marvin', 'Minsky'],
  ['Shafi', 'Goldwasser'], ['Lynn', 'Conway'], ['Ilya', 'Sutskever'], ['Demis', 'Hassabis'],
  ['Tim', 'Berners-Lee'], ['Brian', 'Kernighan'], ['Katherine', 'Johnson'], ['Niklaus', 'Wirth'],
  ['Edsger', 'Dijkstra'], ['Jean', 'Sammet'], ['Jon', 'Postel'], ['Ivan', 'Sutherland'],
  ['Adele', 'Goldberg'], ['John', 'Backus'], ['Karen', 'Spärck Jones'], ['Bob', 'Metcalfe'],
  ['Alan', 'Kay'], ['John', 'McCarthy'], ['Yoshua', 'Bengio'], ['Geoffrey', 'Hinton'],
  ['Yann', 'LeCun'], ['Fei-Fei', 'Li'], ['Bjarne', 'Stroustrup'], ['Guido', 'van Rossum'],
  ['James', 'Gosling'], ['Larry', 'Tesler'], ['Butler', 'Lampson'], ['Charles', 'Thacker'],
  ['Fernando', 'Corbató'], ['Ted', 'Nelson'], ['Ward', 'Cunningham'], ['Anita', 'Borg'],
  ['Sophie', 'Wilson'], ['Steve', 'Furber'], ['Raj', 'Reddy'], ['Edward', 'Feigenbaum'],
  ['Herbert', 'Simon'], ['Allen', 'Newell'], ['Seymour', 'Papert'], ['Cynthia', 'Breazeal'],
  ['Daphne', 'Koller'], ['Kathleen', 'Booth'], ['Evelyn', 'Berezin'], ['Mary', 'Keller'],
  ['Joan', 'Clarke'], ['Robert', 'Kahn'], ['Paul', 'Baran'], ['Jack', 'Kilby'],
  ['Hal', 'Abelson'], ['Gerald', 'Sussman'], ['Peter', 'Norvig'], ['Stuart', 'Russell'],
  ['Mitchell', 'Baker'], ['Brendan', 'Eich'], ['Ray', 'Tomlinson'], ['Lawrence', 'Roberts'],
  ['Juris', 'Hartmanis'], ['Manuel', 'Blum'], ['Silvio', 'Micali'], ['Cleve', 'Moler'],
]

/** Surnames that would tangle with the real Sergey Brin storyline. */
export const BLOCKED_SURNAMES: ReadonlySet<string> = new Set(['Page', 'Brin', 'Pichai', 'Schmidt', 'Wojcicki', 'Mayer'])

/** Real notable people a mix could accidentally produce. */
export const BLOCKED_FULL_NAMES: ReadonlySet<string> = new Set([
  'Paul Allen', 'Bill Gates', 'Steve Jobs', 'Larry Page', 'Sergey Brin', 'Mark Zuckerberg', 'Elon Musk',
  'Sam Altman', 'Jeff Dean', 'Jeff Bezos', 'John Russell', 'Robert Russell', 'Peter Thompson', 'Mary Shannon',
  'John Simon', 'Paul Simon', 'Carly Simon', 'Robert Allen', 'Steve Wilson', 'Brian Wilson', 'Mitchell Johnson',
  'Gerald Ford', 'Herbert Hoover', 'Ted Kennedy', 'Robert Kennedy', 'James Baker', 'John Baker', 'Joan Baez',
  'Mary Wilson', 'Grace Kelly', 'Karen Allen', 'Tim Allen', 'Ray Allen', 'Allen Thompson', 'Ken Russell',
  'Bob Simon', 'Paul Newell', 'Charles Simon', 'Jack Russell', 'Kathleen Kennedy', 'Ward Johnson',
  'Lawrence Kahn', 'Brian Cox', 'Anita Hill', 'Sophie Turner', 'Edward Norton', 'Steve Kerr',
])

const REAL_FULL_NAMES: ReadonlySet<string> = new Set(PIONEERS.map(([f, l]) => `${f} ${l}`))

export function isAllowedName(first: string, last: string): boolean {
  const full = `${first} ${last}`
  if (REAL_FULL_NAMES.has(full) || BLOCKED_FULL_NAMES.has(full)) return false
  if (BLOCKED_SURNAMES.has(last)) return false
  // first and last must come from different pioneers
  return !PIONEERS.some(([f, l]) => f === first && l === last)
}

/**
 * Generates `count` unique homage names, spreading first-name usage evenly
 * (round-robin over shuffled first names, each paired with a different last name).
 */
export function generateNames(rng: Rng, count: number, taken: ReadonlySet<string>): Array<{ firstName: string; lastName: string }> {
  const firsts = rng.shuffle([...new Set(PIONEERS.map(([f]) => f))])
  const lasts = [...new Set(PIONEERS.map(([, l]) => l))]
  const used = new Set(taken)
  const out: Array<{ firstName: string; lastName: string }> = []
  let round = 0
  while (out.length < count) {
    let progressed = false
    for (const first of firsts) {
      if (out.length >= count) break
      const order = rng.shuffle(lasts)
      for (const last of order) {
        const full = `${first} ${last}`
        if (used.has(full) || !isAllowedName(first, last)) continue
        used.add(full)
        out.push({ firstName: first, lastName: last })
        progressed = true
        break
      }
    }
    round++
    if (!progressed || round > 500) throw new Error(`name pool exhausted at ${out.length}`)
  }
  return out
}
