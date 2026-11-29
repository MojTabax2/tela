import { valuePrior, type ConnectionType } from '@tela/core'
import {
  ACADEMIC_TITLES,
  BIG_EMPLOYERS,
  CITIES,
  CLUBS,
  CONFERENCES,
  FACTS,
  INTERESTS,
  OTHER_TITLES,
  STARTUPS,
  TECH_TITLES,
  UNIVERSITIES,
  VC_TITLES,
} from './data.ts'
import { generateNames, isAllowedName } from './names.ts'
import { createRng, slug, snap, type Rng } from './random.ts'
import {
  CAST,
  ENTITIES,
  EXTRA_CAST,
  EXTRA_EDGES,
  EXTRA_ENTITY_EDGES,
  FINDABLE,
  PENDING_REQUESTS,
  STORY_EDGES,
  STORY_ENTITY_EDGES,
  TEMPLATE_IN_RATINGS,
  TEMPLATE_NODES,
} from './story.ts'
import { LIFE_EVENTS } from './lifeEvents.ts'
import { YOU, YOUR_LAST_NAME, type AdjOut, type DemoWorld, type SynthUser } from './types.ts'

export const DEFAULT_SEED = 20261130
export const WORLD_SIZE = 1000
export const GOOGLER_RATERS = 6

type Kind = 'company' | 'school' | 'club' | 'conference' | 'family' | 'neighborhood'
interface Community {
  name: string
  kind: Kind
  city: string
  members: string[]
}

/** Ties per member we aim for inside each kind of community. */
const TIES: Record<Kind, number> = { company: 5, school: 3, club: 4, conference: 3, family: 99, neighborhood: 2.5 }

const VC_FIRMS = new Set(['Granite Peak Capital', 'Pinecrest Ventures', 'Alder Street Capital', 'Rookery Ventures', 'Fieldstone Capital'])

const HOME_CITY: Record<string, string> = {
  Google: 'Mountain View, CA', Stripe: 'San Francisco, CA', Microsoft: 'Seattle, WA', Apple: 'San Jose, CA', Meta: 'Palo Alto, CA',
  Amazon: 'Seattle, WA', Netflix: 'Los Angeles, CA', Airbnb: 'San Francisco, CA', Salesforce: 'San Francisco, CA', NVIDIA: 'San Jose, CA',
  Stanford: 'Palo Alto, CA', MIT: 'Cambridge, MA', 'UC Berkeley': 'Berkeley, CA', 'Carnegie Mellon': 'Pittsburgh, PA',
  'University of Waterloo': 'Waterloo, Canada', Harvard: 'Cambridge, MA', 'Georgia Tech': 'Atlanta, GA', 'University of Toronto': 'Toronto, Canada',
}

/** Communities the story cast belong to (their non-story ties are pruned later where the story needs it). */
const CAST_COMMUNITIES: Record<string, string[]> = {
  'demo-linus-engelbart': ['Lanternfish', 'Hack the Bay 2024'],
  'demo-grace-lamport': ['Stanford', 'Bay Area chess meetup'],
  'demo-dennis-shannon': ['Strange Loop', 'Bay Area chess meetup'],
  'demo-family-hedy': ['Land Park neighbors'],
  'demo-family-vint': ['Land Park neighbors'],
  'demo-family-ada': ['Airbnb', 'Mission Cliffs climbing crew'],
  'demo-margaret-cerf': ['Land Park neighbors', 'UC Berkeley'],
  'demo-alan-kleinrock': ['Google'],
  'demo-barbara-thompson': ['Google', 'Carnegie Mellon'],
  'demo-radia-knuth': ['Northwind Labs', 'Harvard'],
  'demo-whitfield-allen': ['Granite Peak Capital', 'MIT'],
  'demo-judea-minsky': ['Stanford'],
  'demo-shafi-conway': ['Riverbend AI', 'MIT', 'NeurIPS 2025'],
  'demo-ilya-hassabis': ['Google'],
  'demo-tim-pearl': ['Google'],
  'demo-frances-kernighan': ['Sugar & Syntax', 'Lake Merritt running club'],
  'demo-katherine-wirth': ['Brightline Health', 'Sunday sci-fi book club'],
  'demo-edsger-liskov': ['Ironbark Security', 'Mission Cliffs climbing crew'],
  'demo-peter-lampson': ['Stripe', 'Mission Cliffs climbing crew'],
  'demo-cynthia-norvig': ['Willow Robotics', 'Mission Cliffs climbing crew'],
  'demo-seymour-kilby': ['Quarry AI', 'Hack the Bay 2024'],
  'demo-fernando-hamilton': ['Northwind Labs'],
  'demo-sophie-kahn': ['Northwind Labs'],
  'demo-mary-sutherland': ['Stripe'],
  'demo-raj-booth': ['Copperleaf Pay'],
  'demo-juris-abelson': ['Meta', 'Stanford'],
  'demo-brendan-hinton': ['Ember Cloud', 'PyCon US 2025'],
  'demo-jean-postel': ['Stripe'],
  'demo-ivan-goldberg': ['Hearthstone Homes'],
  'demo-lynn-backus': ['UC Berkeley'],
  'demo-karen-metcalfe': ['Paperkite'],
}

/** Story people deep in the chains: their non-story ties must sit ≥ 3 hops from you. */
const DEEP = new Set([
  'demo-grace-lamport', 'demo-dennis-shannon', 'demo-margaret-cerf', 'demo-alan-kleinrock',
  'demo-barbara-thompson', 'demo-whitfield-allen', 'demo-judea-minsky', 'demo-tim-pearl',
])
/** First hops of the story routes: no non-story ties to your other contacts. */
const FIRST_HOPS = new Set(['demo-linus-engelbart', 'demo-family-hedy', 'demo-radia-knuth', 'demo-shafi-conway', 'demo-ilya-hassabis'])

interface Pair {
  a: string
  b: string
  typeAB: ConnectionType
  typeBA: ConnectionType
  story: boolean
}
const pairKey = (a: string, b: string) => (a < b ? `${a}|${b}` : `${b}|${a}`)

function communityType(kind: Kind, rng: Rng): ConnectionType {
  const r = rng.next()
  switch (kind) {
    case 'company':
      return r < 0.82 ? 'coworker' : r < 0.88 ? 'mentor' : r < 0.91 ? 'business_partner' : 'friend'
    case 'school':
      return r < 0.8 ? 'classmate' : 'friend'
    case 'club':
      return r < 0.6 ? 'friend' : r < 0.9 ? 'acquaintance' : 'close_friend'
    case 'conference':
      return r < 0.85 ? 'acquaintance' : 'friend'
    case 'family':
      return 'family'
    case 'neighborhood':
      return 'neighbor'
  }
}

const STATUS = /(Partner|Founder|CEO|CTO|VP|Director|Professor|Principal|Distinguished|Angel)/

export function buildWorld(seed: number = DEFAULT_SEED): DemoWorld {
  const rng = createRng(seed)
  const users: Record<string, SynthUser> = {}

  /* ---- the story cast ---- */
  for (const c of CAST) {
    const { uid, ...rest } = c
    users[uid] = { ...rest, name: `${c.firstName} ${c.lastName}`, synthetic: true, onboarded: true }
  }

  /* ---- background population ---- */
  const taken = new Set<string>([
    ...CAST.filter((c) => c.lastName !== YOUR_LAST_NAME).map((c) => `${c.firstName} ${c.lastName}`),
    ...TEMPLATE_NODES.flatMap((n) => (n.kind === 'person' && n.linkStatus !== 'suggested' && n.lastName && n.lastName !== YOUR_LAST_NAME ? [`${n.firstName} ${n.lastName}`] : [])),
  ])
  const bgCount = WORLD_SIZE - CAST.length
  const names = generateNames(rng, bgCount, taken)

  const communities = new Map<string, Community>()
  const community = (name: string, kind: Kind, city?: string) => {
    let c = communities.get(name)
    if (!c) {
      c = { name, kind, city: city ?? HOME_CITY[name] ?? rng.pick(CITIES), members: [] }
      communities.set(name, c)
    }
    return c
  }
  for (const n of BIG_EMPLOYERS) community(n, 'company')
  for (const n of STARTUPS) community(n, 'company')
  for (const n of ['Lanternfish', 'Sugar & Syntax']) community(n, 'company', 'Oakland, CA')
  for (const n of UNIVERSITIES) community(n, 'school')
  for (const n of CLUBS) community(n, 'club')
  for (const n of CONFERENCES) community(n, 'conference')
  community('Land Park neighbors', 'neighborhood', 'Sacramento, CA')
  for (const n of ['Mission District neighbors', 'Capitol Hill neighbors', 'Park Slope neighbors', 'Rockridge neighbors', 'Hyde Park neighbors']) community(n, 'neighborhood')

  for (const [uid, list] of Object.entries(CAST_COMMUNITIES)) for (const name of list) communities.get(name)!.members.push(uid)

  const companyWeights: Array<[string, number]> = [
    ['Google', 40], ['Stripe', 24], ['Microsoft', 22], ['Apple', 20], ['Meta', 20], ['Amazon', 20], ['Netflix', 12], ['Airbnb', 12], ['Salesforce', 12], ['NVIDIA', 14],
    ...STARTUPS.map((s, i) => [s, 5 + ((i * 7) % 9)] as [string, number]),
  ]
  const totalWeight = companyWeights.reduce((s, [, w]) => s + w, 0)
  const pickCompany = () => {
    let x = rng.next() * totalWeight
    for (const [name, w] of companyWeights) if ((x -= w) <= 0) return name
    return companyWeights[0]![0]
  }

  const bgIds: string[] = []
  for (const nm of names) {
    const uid = `demo-${slug(`${nm.firstName} ${nm.lastName}`)}`
    bgIds.push(uid)
    const roll = rng.next()
    let company: string
    let title: string
    let role: string
    if (roll < 0.75) {
      company = pickCompany()
      title = VC_FIRMS.has(company) ? rng.pick(VC_TITLES) : rng.pick(TECH_TITLES)
      role = title === 'Founder' || title.startsWith('Co-founder') ? `${title} of ${company}` : `${title} at ${company}`
      communities.get(company)!.members.push(uid)
    } else if (roll < 0.83) {
      company = rng.pick(UNIVERSITIES)
      title = rng.pick(ACADEMIC_TITLES)
      role = `${title}, ${company}`
      communities.get(company)!.members.push(uid)
    } else {
      company = 'Independent'
      title = rng.pick(OTHER_TITLES)
      role = title
    }
    if (rng.chance(0.55)) {
      const school = rng.pick(UNIVERSITIES)
      if (!communities.get(school)!.members.includes(uid)) communities.get(school)!.members.push(uid)
    }
    if (rng.chance(0.7)) communities.get(rng.pick([...CLUBS, ...CONFERENCES]))!.members.push(uid)
    if (rng.chance(0.2)) communities.get(rng.pick([...CLUBS, ...CONFERENCES]))!.members.push(uid)
    if (rng.chance(0.18)) communities.get(rng.pick(['Mission District neighbors', 'Capitol Hill neighbors', 'Park Slope neighbors', 'Rockridge neighbors', 'Hyde Park neighbors']))!.members.push(uid)

    const homeCity = company !== 'Independent' && rng.chance(0.7) ? (HOME_CITY[company] ?? communities.get(company)?.city ?? rng.pick(CITIES)) : rng.pick(CITIES)
    const interests = rng.shuffle(INTERESTS).slice(0, 3)
    const fact = rng.chance(0.55)
      ? rng.pick(FACTS)
      : rng.pick([
          `Has been into ${interests[0]} since age ${rng.int(8, 16)}`,
          `Organizes a monthly ${interests[1]} meetup`,
          `Once spent a whole summer doing nothing but ${interests[0]}`,
          `Can talk about ${interests[2]} for three hours straight`,
        ])
    const bio = rng.pick([
      `${role}. ${cap(interests[0]!)} on weekends.`,
      `${role}. Into ${interests[0]} and ${interests[1]}.`,
      `${role}, based in ${homeCity.split(',')[0]}. Ask me about ${interests[2]}.`,
      `${role}. Previously somewhere smaller and scrappier.`,
    ])
    users[uid] = {
      firstName: nm.firstName,
      lastName: nm.lastName,
      name: `${nm.firstName} ${nm.lastName}`,
      role,
      city: homeCity,
      bio,
      interests,
      fact: { text: fact, visible: true },
      work: { company, title },
      synthetic: true,
      onboarded: true,
    }
  }

  /* ---- families: small households sharing a last name ---- */
  const familyPool = rng.shuffle(bgIds).slice(0, 56)
  for (let f = 0; f < 14; f++) {
    const members = familyPool.slice(f * 4, f * 4 + 4)
    const head = users[members[0]!]!
    const c = community(`${head.lastName} family`, 'family', head.city)
    for (const uid of members) {
      const u = users[uid]!
      const full = `${u.firstName} ${head.lastName}`
      if (uid !== members[0] && isAllowedName(u.firstName, head.lastName) && !taken.has(full) && !Object.values(users).some((x) => x.name === full)) {
        u.lastName = head.lastName
        u.name = full
      }
      u.city = head.city
      c.members.push(uid)
    }
  }

  /* ---- ties ---- */
  const pairs = new Map<string, Pair>()
  const addPair = (a: string, b: string, typeAB: ConnectionType, typeBA: ConnectionType = typeAB, story = false) => {
    if (a === b) return
    const key = pairKey(a, b)
    if (pairs.get(key)?.story && !story) return
    pairs.set(key, { a, b, typeAB, typeBA, story })
  }
  for (const c of communities.values()) {
    const m = c.members
    const p = Math.min(1, TIES[c.kind] / Math.max(1, m.length - 1))
    for (let i = 0; i < m.length; i++) {
      for (let j = i + 1; j < m.length; j++) {
        if (!rng.chance(p)) continue
        if (c.kind === 'family') {
          const partners = i === 0 && j === 1
          addPair(m[i]!, m[j]!, partners ? 'partner' : 'family')
        } else {
          addPair(m[i]!, m[j]!, communityType(c.kind, rng))
        }
      }
    }
  }
  // Small-world shortcuts (Watts–Strogatz style rewiring)
  const everyone = Object.keys(users)
  for (const uid of bgIds) {
    const k = rng.int(1, 3)
    for (let i = 0; i < k; i++) {
      const other = rng.pick(everyone)
      const t: ConnectionType = rng.chance(0.15) ? 'close_friend' : rng.chance(0.6) ? 'friend' : 'acquaintance'
      addPair(uid, other, t)
    }
  }
  // The story, exact (overrides any generated tie between the same people)
  for (const e of STORY_EDGES) addPair(e.a, e.b, e.typeAB, e.typeBA ?? e.typeAB, true)

  /* ---- Sergey's background raters: a few Googlers, kept far from you ---- */
  const googlers = rng
    .shuffle(communities.get('Google')!.members.filter((u) => !(u in CAST_COMMUNITIES)))
    .slice(0, GOOGLER_RATERS)

  /* ---- keep the story's shape: prune ties that would shortcut it ---- */
  const youNeighbors = new Set<string>([...Object.keys(TEMPLATE_IN_RATINGS), ...linkedTemplateUids(), ...suggestedTemplateUids(), ...PENDING_REQUESTS.map((p) => p.uid)])
  const deep = new Set([...DEEP, ...googlers])
  for (let round = 0; round < 12; round++) {
    const dist = bfs(pairs, youNeighbors)
    let removed = 0
    for (const [key, p] of pairs) {
      if (p.story) continue
      const da = dist.get(p.a) ?? Infinity
      const db = dist.get(p.b) ?? Infinity
      const bad =
        (deep.has(p.a) && db <= 2) ||
        (deep.has(p.b) && da <= 2) ||
        (FIRST_HOPS.has(p.a) && db <= 1) ||
        (FIRST_HOPS.has(p.b) && da <= 1)
      if (bad) {
        pairs.delete(key)
        removed++
      }
    }
    if (!removed) break
  }

  /* ---- ratings → the routing projection (adj) ---- */
  const adj: DemoWorld['adj'] = {}
  for (const uid of Object.keys(users).sort()) adj[uid] = { out: {} }
  const storyRatings = new Map<string, { rAB: number; rBA?: number; gAB?: number; gBA?: number }>()
  for (const e of STORY_EDGES) storyRatings.set(`${e.a}>${e.b}`, e)

  /** Gravity the owner gives a contact: high for founders, partners, professors, execs. */
  const gravityFor = (target: string): number | undefined => {
    const t = users[target]!
    if (STATUS.test(t.role) || STATUS.test(t.work.title)) return rng.chance(0.6) ? snap(7.5 + rng.normal(1), 0.5) : undefined
    return rng.chance(0.12) ? snap(4 + rng.normal(1.3), 0.5) : undefined
  }

  for (const key of [...pairs.keys()].sort()) {
    const p = pairs.get(key)!
    const set = (from: string, to: string, r: number, type: ConnectionType, faint: boolean, g?: number) => {
      const entry: AdjOut = { r, kind: 'person', type, faint }
      if (g != null) entry.g = g
      adj[from]!.out[`u:${to}`] = entry
    }
    if (p.story) {
      const s = storyRatings.get(`${p.a}>${p.b}`)!
      set(p.a, p.b, s.rAB, p.typeAB, false, s.gAB)
      if (s.rBA != null) set(p.b, p.a, s.rBA, p.typeBA, false, s.gBA)
      continue
    }
    const faint = rng.chance(0.1)
    let rAB = snap(valuePrior(p.typeAB) + rng.normal(1.2))
    let rBA = snap(valuePrior(p.typeBA) + rng.normal(1.2))
    if (rng.chance(0.3)) {
      const shift = (rng.chance(0.5) ? 1 : -1) * (1.5 + rng.next() * 1.5)
      if (rng.chance(0.5)) rAB = snap(rAB + shift)
      else rBA = snap(rBA + shift)
    }
    const oneSided = rng.next()
    if (oneSided >= 0.04) set(p.a, p.b, rAB, p.typeAB, faint, gravityFor(p.b))
    if (oneSided < 0.04 || oneSided >= 0.08) set(p.b, p.a, rBA, p.typeBA, faint, gravityFor(p.a))
  }
  for (const e of STORY_ENTITY_EDGES) {
    adj[e.from]!.out[`e:${e.entity}`] = { r: e.r, kind: 'person', type: e.type, faint: false, ...(e.g != null ? { g: e.g } : {}) }
  }
  for (const g of googlers) {
    adj[g]!.out['e:sergey-brin'] = { r: snap(4 + rng.next() * 2), kind: 'person', type: 'acquaintance', faint: false, g: 10 }
  }

  // The "find me" person gets contact facts (after generation: no effect on the random world).
  const findable = users[FINDABLE.uid]
  if (findable) Object.assign(findable, { email: FINDABLE.email, phones: [...FINDABLE.phones], dob: FINDABLE.dob })

  // Kevin Bacon's six degrees and a few notable people, also after generation (see EXTRA_CAST).
  for (const c of EXTRA_CAST) {
    const { uid, ...rest } = c
    users[uid] = { ...rest, name: `${c.firstName} ${c.lastName}`, synthetic: true, onboarded: true }
    adj[uid] = { out: {} }
  }
  const tie = (from: string, to: string, r: number, type: ConnectionType, g?: number) => {
    adj[from]!.out[`u:${to}`] = { r, kind: 'person', type, faint: false, ...(g != null ? { g } : {}) }
  }
  for (const e of EXTRA_EDGES) {
    tie(e.a, e.b, e.rAB, e.typeAB, e.gAB)
    if (e.rBA != null) tie(e.b, e.a, e.rBA, e.typeBA ?? e.typeAB, e.gBA)
  }
  for (const e of EXTRA_ENTITY_EDGES) {
    adj[e.from]!.out[`e:${e.entity}`] = { r: e.r, kind: 'person', type: e.type, faint: false, ...(e.g != null ? { g: e.g } : {}) }
  }

  return {
    version: 1,
    seed,
    users,
    adj,
    entities: { ...ENTITIES },
    template: {
      nodes: TEMPLATE_NODES.map((n) => ({ ...n })),
      inRatings: { ...TEMPLATE_IN_RATINGS },
      pendingRequests: PENDING_REQUESTS.map((p) => ({ ...p })),
      crushOnYou: ['demo-mary-sutherland', 'demo-brendan-hinton'],
    },
    lifeEvents: LIFE_EVENTS.map((e) => ({ ...e })),
  }
}

function cap(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1)
}

/** Matched but not yet connected (the judge may connect them): kept out of Sergey's reach too. */
export function suggestedTemplateUids(): string[] {
  return TEMPLATE_NODES.flatMap((n) => (n.linkStatus === 'suggested' && n.linkedUid ? [n.linkedUid] : []))
}

export function linkedTemplateUids(): string[] {
  return TEMPLATE_NODES.flatMap((n) => (n.linkStatus === 'confirmed' && n.linkedUid ? [n.linkedUid] : []))
}

/** Undirected hop distances from YOU over synthetic ties (YOU's neighbors given explicitly). */
function bfs(pairs: Map<string, Pair>, youNeighbors: ReadonlySet<string>): Map<string, number> {
  const nbr = new Map<string, string[]>()
  const link = (a: string, b: string) => {
    let l = nbr.get(a)
    if (!l) nbr.set(a, (l = []))
    l.push(b)
  }
  for (const p of pairs.values()) {
    link(p.a, p.b)
    link(p.b, p.a)
  }
  const dist = new Map<string, number>([[YOU, 0]])
  let frontier = [...youNeighbors]
  for (const u of frontier) dist.set(u, 1)
  let d = 1
  while (frontier.length) {
    const next: string[] = []
    for (const u of frontier) for (const v of nbr.get(u) ?? []) if (!dist.has(v)) (dist.set(v, d + 1), next.push(v))
    frontier = next
    d++
  }
  return dist
}
