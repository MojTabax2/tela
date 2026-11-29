import type { z } from 'zod'
import type { ConnectionType, PersonNode, PlaceNode } from '@tela/core'
import { YOUR_LAST_NAME, type Entity, type SynthUser, type TemplateNode } from './types.ts'

/**
 * The hand-written story (docs/07-demo-world.md §2–3). Changing who is in a chain is a
 * one-line edit here and a reseed. Ratings on story edges are EXACT (they reproduce the
 * calibrated Reach numbers); everything else in the world is generated around them.
 */

interface CastMember extends Omit<SynthUser, 'name' | 'synthetic' | 'onboarded'> {
  uid: string
}

const cast = (
  uid: string,
  firstName: string,
  lastName: string,
  title: string,
  company: string,
  city: string,
  interests: string[],
  fact: string,
  bio: string,
  role?: string,
): CastMember => ({
  uid,
  firstName,
  lastName,
  role: role ?? `${title} at ${company}`,
  city,
  bio,
  interests,
  fact: { text: fact, visible: true },
  work: { company, title },
})

export const CAST: readonly CastMember[] = [
  // Route 1
  cast('demo-linus-engelbart', 'Linus', 'Engelbart', 'Founder', 'Lanternfish', 'Oakland, CA', ['sci-fi', 'mechanical keyboards', 'climbing'],
    'Has shipped four hackathon projects that became real products', 'Indie founder and full-stack engineer. Builds small tools people end up loving.', 'Indie founder and full-stack engineer'),
  cast('demo-grace-lamport', 'Grace', 'Lamport', 'Angel investor', 'Independent', 'Palo Alto, CA', ['sailing', 'chess', 'specialty coffee'],
    'Wrote some of the earliest infrastructure code at her first job', 'Early engineer turned angel investor. Backs technical founders before anyone else does.', 'Angel investor, early Google engineer'),
  cast('demo-dennis-shannon', 'Dennis', 'Shannon', 'Distinguished engineer (retired)', 'Google', 'Los Altos, CA', ['astronomy', 'woodworking', 'jazz'],
    'Keeps a telescope in his garage that he built himself', 'Spent two decades building search infrastructure. Now mentors founders and teaches a night class.', 'Retired engineering lead, early Google'),
  // Route 2 (family)
  cast('demo-family-hedy', 'Hedy', YOUR_LAST_NAME, 'Chemistry teacher (retired)', 'Sacramento Unified', 'Sacramento, CA', ['gardening', 'crosswords', 'baking'],
    'Taught chemistry for 31 years and still gets letters from students', 'Retired chemistry teacher. Gardener, baker, keeper of every birthday card.', 'Retired chemistry teacher'),
  cast('demo-family-vint', 'Vint', YOUR_LAST_NAME, 'Civil engineer (retired)', 'Caltrans', 'Sacramento, CA', ['vintage radios', 'fishing', 'history podcasts'],
    'Restores 1950s radios and gives them to the neighbors', 'Retired civil engineer. Fixes anything with a dial.', 'Retired civil engineer'),
  cast('demo-family-ada', 'Ada', YOUR_LAST_NAME, 'Product designer', 'Airbnb', 'San Francisco, CA', ['climbing', 'fountain pens', 'film photography'],
    'Climbed El Capitan in three days', 'Product designer. Climbs every weekend, collects fountain pens.'),
  cast('demo-margaret-cerf', 'Margaret', 'Cerf', 'Pediatrician', 'Sutter Health', 'Sacramento, CA', ['quilting', 'hiking', 'piano'],
    'Delivered a baby in a snowed-in cabin once', 'Pediatrician for thirty years. Your mom’s college roommate.'),
  cast('demo-alan-kleinrock', 'Alan', 'Kleinrock', 'Software engineer', 'Google', 'Mountain View, CA', ['cycling', 'board games', 'cooking'],
    'Bikes to work every day of the year', 'Software engineer on infrastructure. Cooks too much on Sundays.'),
  cast('demo-barbara-thompson', 'Barbara', 'Thompson', 'Engineering director', 'Google', 'Palo Alto, CA', ['tennis', 'opera', 'gardening'],
    'Ran the Boston Marathon twice', 'Engineering director. Builds teams that build platforms.'),
  // Route 3
  cast('demo-radia-knuth', 'Radia', 'Knuth', 'Head of Partnerships', 'Northwind Labs', 'San Francisco, CA', ['skiing', 'wine', 'board games'],
    'Spent four years as a VC before joining a startup', 'Head of Partnerships. Former venture investor who missed building things.', 'Head of Partnerships, ex-VC'),
  cast('demo-whitfield-allen', 'Whitfield', 'Allen', 'Partner', 'Granite Peak Capital', 'Menlo Park, CA', ['sailing', 'cryptography history', 'wine'],
    'Holds a pilot license for gliders', 'Partner at an early-stage fund. Radia’s former partner.'),
  cast('demo-judea-minsky', 'Judea', 'Minsky', 'Professor of Computer Science', 'Stanford', 'Palo Alto, CA', ['philosophy', 'piano', 'hiking'],
    'Teaches the most oversubscribed seminar in the department', 'Professor of computer science. Works on causal reasoning.', 'Professor of Computer Science, Stanford'),
  // Route 4 and 5
  cast('demo-shafi-conway', 'Shafi', 'Conway', 'Cryptography researcher', 'Riverbend AI', 'Cambridge, MA', ['chess', 'running', 'puzzles'],
    'Has a proof named after her cat (unofficially)', 'Cryptography researcher. Met you once at NeurIPS.'),
  cast('demo-ilya-hassabis', 'Ilya', 'Hassabis', 'Product manager', 'Google', 'Mountain View, CA', ['Formula 1', 'chess', 'running'],
    'Speaks four languages, badly in one of them', 'Product manager. A LinkedIn connection you have never actually talked to.'),
  cast('demo-tim-pearl', 'Tim', 'Pearl', 'Engineering manager', 'Google', 'Mountain View, CA', ['cycling', 'vinyl records', 'cooking'],
    'Once cooked dinner for 200 people at a wedding', 'Engineering manager. Ilya’s teammate.'),
  // Friends with seeded moments (news, reminders, traits)
  cast('demo-frances-kernighan', 'Frances', 'Kernighan', 'Owner', 'Sugar & Syntax', 'Oakland, CA', ['baking', 'frosting art', 'jazz'],
    'Won a regional cake competition at 16', 'Pastry chef opening her own bakery in Oakland.', 'Pastry chef, opening her own bakery'),
  cast('demo-katherine-wirth', 'Katherine', 'Wirth', 'Data scientist', 'Brightline Health', 'Berkeley, CA', ['gardening', 'reading on trains', 'yoga'],
    'Grows blue hydrangeas that win neighborhood prizes', 'Data scientist in health tech. Reads on every train ride.'),
  cast('demo-edsger-liskov', 'Edsger', 'Liskov', 'Security engineer', 'Ironbark Security', 'San Francisco, CA', ['climbing', 'puzzles', 'jazz'],
    'Can solve a Rubik’s cube in under a minute', 'Security engineer. Terrified of spiders, fearless about everything else.'),
  // Linked friends, coworkers and contacts on your map
  cast('demo-peter-lampson', 'Peter', 'Lampson', 'Staff engineer', 'Stripe', 'Oakland, CA', ['climbing', 'kayaking', 'sci-fi'],
    'Hiked the entire Pacific Crest Trail', 'Staff engineer. Your Tuesday climbing partner.'),
  cast('demo-cynthia-norvig', 'Cynthia', 'Norvig', 'Robotics engineer', 'Willow Robotics', 'Berkeley, CA', ['climbing', 'robotics', 'pottery'],
    'Built a robot that waters her plants', 'Robotics engineer. Climbs, throws pots, builds robots.'),
  cast('demo-seymour-kilby', 'Seymour', 'Kilby', 'ML engineer', 'Quarry AI', 'San Francisco, CA', ['open source', 'chess', 'cycling'],
    'Maintains an open-source library with 20k stars', 'ML engineer. Your Hack the Bay teammate.'),
  cast('demo-fernando-hamilton', 'Fernando', 'Hamilton', 'Senior software engineer', 'Northwind Labs', 'San Francisco, CA', ['soccer', 'cooking', 'vinyl records'],
    'Played semi-pro soccer in Spain', 'Senior software engineer at Northwind Labs.'),
  cast('demo-sophie-kahn', 'Sophie', 'Kahn', 'Product designer', 'Northwind Labs', 'Oakland, CA', ['urban sketching', 'pottery', 'hiking'],
    'Sketches every city she visits', 'Product designer at Northwind Labs.'),
  cast('demo-mary-sutherland', 'Mary', 'Sutherland', 'VP of Engineering', 'Stripe', 'San Francisco, CA', ['tennis', 'mentoring', 'history podcasts'],
    'Started a free coding club at her old high school', 'VP of Engineering. Mentors first-time managers.'),
  cast('demo-raj-booth', 'Raj', 'Booth', 'Operations lead', 'Copperleaf Pay', 'San Jose, CA', ['cricket', 'cooking', 'Formula 1'],
    'Can recite every F1 world champion in order', 'Operations lead. One of your first customers.'),
  cast('demo-juris-abelson', 'Juris', 'Abelson', 'Research scientist', 'Meta', 'Menlo Park, CA', ['chess', 'running', 'astronomy'],
    'Was the youngest TA in his department', 'Research scientist. You took systems together at Stanford.'),
  cast('demo-brendan-hinton', 'Brendan', 'Hinton', 'Developer advocate', 'Ember Cloud', 'Portland, OR', ['surfing', 'stand-up comedy', 'open source'],
    'Does stand-up at open mics on Thursdays', 'Developer advocate. Funnier on stage than in Slack.'),
  // Already have you on their map (G4 backfill inbox)
  cast('demo-jean-postel', 'Jean', 'Postel', 'Product manager', 'Stripe', 'Seattle, WA', ['hiking', 'board games', 'coffee'],
    'Has a sourdough starter older than her first job', 'Product manager. Worked with you on a side project years ago.'),
  cast('demo-ivan-goldberg', 'Ivan', 'Goldberg', 'Architect', 'Hearthstone Homes', 'Portland, OR', ['woodworking', 'cycling', 'urban sketching'],
    'Designed a house with no right angles', 'Architect. Builds homes that feel like cabins.'),
  cast('demo-lynn-backus', 'Lynn', 'Backus', 'Associate professor', 'UC Berkeley', 'Berkeley, CA', ['birding', 'piano', 'hiking'],
    'Has seen 400 bird species', 'Associate professor of HCI.'),
  cast('demo-karen-metcalfe', 'Karen', 'Metcalfe', 'Co-founder & CEO', 'Paperkite', 'Brooklyn, NY', ['running', 'poetry', 'specialty coffee'],
    'Writes a haiku every morning before email', 'Co-founder of Paperkite.'),
]

export const ENTITIES: Readonly<Record<string, Entity>> = {
  'sergey-brin': { name: 'Sergey Brin', role: 'Co-founder, Google', publicLinks: ['https://en.wikipedia.org/wiki/Sergey_Brin'] },
  google: { name: 'Google', role: 'Technology company', publicLinks: ['https://about.google'], kind: 'org' },
  stanford: { name: 'Stanford University', role: 'University', publicLinks: ['https://www.stanford.edu'], kind: 'org' },
  // A nod to "six degrees of Kevin Bacon": six strong, warm introductions away (EXTRA_EDGES).
  'kevin-bacon': { name: 'Kevin Bacon', role: 'Actor', publicLinks: ['https://en.wikipedia.org/wiki/Kevin_Bacon'] },
  // The office, not the officeholder.
  'president-of-france': { name: 'President of France', role: 'Head of state, French Republic', publicLinks: ['https://www.elysee.fr'], headline: 'the President of France' },
}

/** A planted relationship between two synthetic users: a→b rated rAB, b→a rated rBA (omit for one-sided). */
export interface StoryEdge {
  a: string
  b: string
  rAB: number
  rBA?: number
  typeAB: ConnectionType
  typeBA?: ConnectionType
  /** gravity a gives b / b gives a */
  gAB?: number
  gBA?: number
}

/** Story edges between synthetic users (docs/07 §2 table, exact). */
export const STORY_EDGES: readonly StoryEdge[] = [
  // Route 1: Linus → Grace → Dennis → Sergey
  { a: 'demo-linus-engelbart', b: 'demo-grace-lamport', rAB: 8.5, rBA: 8, typeAB: 'close_friend', typeBA: 'close_friend', gAB: 9, gBA: 6 },
  { a: 'demo-grace-lamport', b: 'demo-dennis-shannon', rAB: 9, rBA: 8.5, typeAB: 'mentor', typeBA: 'coworker', gAB: 9.5, gBA: 8.5 },
  // Route 2: Mom → Margaret → Alan → Barbara → Sergey
  { a: 'demo-family-hedy', b: 'demo-margaret-cerf', rAB: 7, rBA: 7, typeAB: 'friend', typeBA: 'friend' },
  { a: 'demo-margaret-cerf', b: 'demo-alan-kleinrock', rAB: 9, rBA: 9, typeAB: 'family', typeBA: 'family' },
  { a: 'demo-alan-kleinrock', b: 'demo-barbara-thompson', rAB: 8, rBA: 7, typeAB: 'mentor', typeBA: 'coworker', gAB: 8.5 },
  // Route 3: Radia → Whitfield → Judea → Sergey
  { a: 'demo-radia-knuth', b: 'demo-whitfield-allen', rAB: 8, rBA: 7, typeAB: 'business_partner', typeBA: 'business_partner', gAB: 8 },
  { a: 'demo-whitfield-allen', b: 'demo-judea-minsky', rAB: 7, rBA: 7, typeAB: 'friend', typeBA: 'friend', gAB: 8.5 },
  // Route 4: Shafi → Grace
  { a: 'demo-shafi-conway', b: 'demo-grace-lamport', rAB: 8, rBA: 7, typeAB: 'mentor', typeBA: 'friend', gAB: 9 },
  // Route 5: Ilya → Tim → Barbara
  { a: 'demo-ilya-hassabis', b: 'demo-tim-pearl', rAB: 7, rBA: 7, typeAB: 'coworker', typeBA: 'coworker' },
  { a: 'demo-tim-pearl', b: 'demo-barbara-thompson', rAB: 7, rBA: 6, typeAB: 'coworker', typeBA: 'coworker', gAB: 8 },
  // Texture among people you know. Deliberately none touching a story first hop (Linus, Mom,
  // Radia, Shafi, Ilya): "you → Frances → Linus → …" would otherwise outrank Mom's route.
  { a: 'demo-family-vint', b: 'demo-family-ada', rAB: 9, rBA: 8.5, typeAB: 'family', typeBA: 'family' },
  { a: 'demo-frances-kernighan', b: 'demo-katherine-wirth', rAB: 7, rBA: 6.5, typeAB: 'friend', typeBA: 'friend' },
  { a: 'demo-peter-lampson', b: 'demo-cynthia-norvig', rAB: 7, rBA: 7, typeAB: 'friend', typeBA: 'friend' },
  { a: 'demo-edsger-liskov', b: 'demo-peter-lampson', rAB: 6, rBA: 6, typeAB: 'friend', typeBA: 'friend' },
  { a: 'demo-fernando-hamilton', b: 'demo-sophie-kahn', rAB: 6.5, rBA: 6.5, typeAB: 'coworker', typeBA: 'coworker' },
]

/** Sergey Brin's raters in the story (one-sided: entities rate nobody). */
export const STORY_ENTITY_EDGES: ReadonlyArray<{ from: string; entity: string; r: number; type: ConnectionType; g?: number }> = [
  { from: 'demo-dennis-shannon', entity: 'sergey-brin', r: 9, type: 'close_friend', g: 10 },
  { from: 'demo-barbara-thompson', entity: 'sergey-brin', r: 8, type: 'coworker', g: 10 },
  { from: 'demo-judea-minsky', entity: 'sergey-brin', r: 6, type: 'acquaintance', g: 10 },
]

/**
 * Added after the world is generated (so the random world and the Sergey story don't move).
 * Each chain hangs off one person you know and leads nowhere else, so it can't shortcut
 * any other route: Kevin Bacon's six degrees through Frances, and a research VP through Ada.
 */
export const EXTRA_CAST: readonly CastMember[] = [
  cast('demo-rosa-escoffier', 'Rosa', 'Escoffier', 'Owner', 'Golden Hour Catering', 'Los Angeles, CA', ['baking', 'farmers markets', 'old movies'],
    'Has fed the crews of forty feature films', 'Caters film sets across LA. Went to pastry school with Frances.', 'Film-set caterer, Golden Hour Catering'),
  cast('demo-orson-varda', 'Orson', 'Varda', 'Location manager', 'Paper Lantern Pictures', 'Los Angeles, CA', ['photography', 'hiking', 'film scores'],
    'Has scouted locations on five continents', 'Location manager. Knows every rooftop in Los Angeles.'),
  cast('demo-agnes-kubrick', 'Agnes', 'Kubrick', 'Casting director', 'Kubrick Casting', 'Los Angeles, CA', ['theater', 'tennis', 'espresso'],
    'Cast her first feature at 23', 'Casting director for film and television.'),
  cast('demo-sidney-truffaut', 'Sidney', 'Truffaut', 'Film producer', 'Paper Lantern Pictures', 'Los Angeles, CA', ['jazz', 'vintage cars', 'screenwriting'],
    'Has produced three films with the same lead actor', 'Independent film producer.'),
  cast('demo-irene-rumelhart', 'Irene', 'Rumelhart', 'VP of Research', 'Riverbend AI', 'San Francisco, CA', ['climbing', 'cello', 'reinforcement learning'],
    'Wrote her first neural network in high school', 'VP of Research at Riverbend AI. Climbs with Ada most weekends.'),
]

/** Ties for EXTRA_CAST (exact ratings, both ways): every hop strong. */
export const EXTRA_EDGES: readonly StoryEdge[] = [
  // You -> Frances -> Rosa -> Orson -> Agnes -> Sidney -> Kevin Bacon
  { a: 'demo-frances-kernighan', b: 'demo-rosa-escoffier', rAB: 8.5, rBA: 8.5, typeAB: 'close_friend', typeBA: 'close_friend' },
  { a: 'demo-rosa-escoffier', b: 'demo-orson-varda', rAB: 8, rBA: 8, typeAB: 'friend', typeBA: 'friend' },
  { a: 'demo-orson-varda', b: 'demo-agnes-kubrick', rAB: 8, rBA: 8, typeAB: 'coworker', typeBA: 'coworker', gAB: 7 },
  { a: 'demo-agnes-kubrick', b: 'demo-sidney-truffaut', rAB: 8.5, rBA: 8, typeAB: 'business_partner', typeBA: 'business_partner', gAB: 8 },
  // You -> Ada -> Irene
  { a: 'demo-family-ada', b: 'demo-irene-rumelhart', rAB: 8.5, rBA: 8.5, typeAB: 'close_friend', typeBA: 'close_friend', gAB: 9 },
]

/** Public figures' raters added with EXTRA_CAST (entities rate nobody, so these never shortcut). */
export const EXTRA_ENTITY_EDGES: ReadonlyArray<{ from: string; entity: string; r: number; type: ConnectionType; g?: number }> = [
  { from: 'demo-sidney-truffaut', entity: 'kevin-bacon', r: 9, type: 'close_friend', g: 9.5 },
  { from: 'demo-whitfield-allen', entity: 'president-of-france', r: 6.5, type: 'acquaintance', g: 10 },
]

/** Story people whose non-story ties must stay far from you (Sergey's raters). */
export const SERGEY_RATERS = STORY_ENTITY_EDGES.map((e) => e.from)

/* ---------------- the judge's own demo map ("you" template) ---------------- */

const email = (local: string, domain: string) => ({ kind: 'email' as const, value: `${local}@${domain}` })
const phone = (n: number) => ({ kind: 'phone' as const, value: `+1415555${String(100 + n).padStart(4, '0')}` })

type PersonIn = Omit<z.input<typeof PersonNode>, 'kind' | 'name'> & { id: string; dobInDays?: number }
type PlaceIn = Omit<z.input<typeof PlaceNode>, 'kind'> & { id: string }
const person = (p: PersonIn): TemplateNode =>
  ({
    kind: 'person',
    name: [p.firstName, p.lastName].filter(Boolean).join(' '),
    linkStatus: 'none',
    source: 'seed',
    ...p,
  }) as TemplateNode
const place = (p: PlaceIn): TemplateNode => ({ kind: 'place', linkStatus: 'none', source: 'seed', ...p }) as TemplateNode
const linked = (uid: string) => ({ linkStatus: 'confirmed' as const, linkedUid: uid })

export const TEMPLATE_NODES: readonly TemplateNode[] = [
  // places
  place({ id: 't-reunion', name: 'Family reunion 2025', type: 'family_event', value: 6, description: 'Lake Tahoe, every August.' }),
  place({ id: 't-northwind', name: 'Northwind Labs', type: 'work', value: 7, description: 'Your company.', website: 'https://northwindlabs.example', gravity: 5 }),
  place({ id: 't-hackathon', name: 'Hack the Bay 2024', type: 'conference', value: 7, description: 'Where you met Linus.' }),
  place({ id: 't-neurips', name: 'NeurIPS 2025', type: 'conference', value: 4, gravity: 7 }),
  place({ id: 't-stanford', name: 'Stanford', type: 'school', value: 5, publicEntityId: 'stanford', gravity: 9 }),
  place({ id: 't-climbing', name: 'Mission Cliffs climbing crew', type: 'community', value: 6, description: 'Tuesdays and Thursdays, 7pm.' }),
  place({ id: 't-googleio', name: 'Google I/O 2025', type: 'conference', value: 3, publicEntityId: 'google' }),
  place({ id: 't-linkedin', name: 'LinkedIn', type: 'linkedin', value: 0.5, description: '312 connections, imported.' }),
  // family
  person({ id: 't-hedy', firstName: 'Hedy', lastName: YOUR_LAST_NAME, type: 'family', subtype: 'parent', value: 10, gravity: 4, role: 'Retired chemistry teacher',
    traits: [{ text: 'Loves Sunday calls', sentiment: 'likes', object: 'Sunday calls', category: 'family' }, { text: 'Allergic to lilies', sentiment: 'dislikes', object: 'lilies', category: 'health' }, { text: 'Keeps every birthday card', sentiment: 'fact', object: 'birthday cards', category: 'family' }],
    contacts: [email('hedy.home', 'gmail.example'), phone(1)], dob: '1961-04-18', ...linked('demo-family-hedy') }),
  person({ id: 't-vint', firstName: 'Vint', lastName: YOUR_LAST_NAME, type: 'family', subtype: 'parent', value: 9.5, gravity: 4.5, role: 'Retired civil engineer',
    traits: [{ text: 'Restores old radios', sentiment: 'likes', object: 'old radios', category: 'hobbies' }, { text: 'Hates surprise parties', sentiment: 'dislikes', object: 'surprise parties', category: 'other' }],
    contacts: [phone(2)], dob: '1958-09-02', ...linked('demo-family-vint') }),
  person({ id: 't-ada', firstName: 'Ada', lastName: YOUR_LAST_NAME, type: 'family', subtype: 'sibling', value: 9, gravity: 6, role: 'Product designer at Airbnb',
    traits: [{ text: 'Climbs every weekend', sentiment: 'likes', object: 'climbing', category: 'hobbies' }, { text: 'Collects fountain pens', sentiment: 'likes', object: 'fountain pens', category: 'gifts' }],
    contacts: [email('ada.designs', 'gmail.example'), phone(3)], socials: [{ platform: 'Instagram', handle: 'ada.draws' }], ...linked('demo-family-ada') }),
  person({ id: 't-evelyn', firstName: 'Evelyn', lastName: YOUR_LAST_NAME, type: 'family', subtype: 'grandparent', value: 8, role: 'Retired nurse',
    traits: [{ text: 'Best rhubarb pie in the county', sentiment: 'fact', object: 'rhubarb pie', category: 'food' }], contacts: [phone(4)], dob: '1938-12-21' }),
  person({ id: 't-douglas', firstName: 'Douglas', lastName: YOUR_LAST_NAME, type: 'family', subtype: 'extended', value: 5, placeId: 't-reunion', role: 'High-school football coach' }),
  person({ id: 't-joan', firstName: 'Joan', lastName: YOUR_LAST_NAME, type: 'family', subtype: 'extended', value: 4.5, placeId: 't-reunion', role: 'Nursing student' }),
  // friends
  person({ id: 't-linus', firstName: 'Linus', lastName: 'Engelbart', type: 'close_friend', value: 9, gravity: 6, placeId: 't-hackathon', role: 'Indie founder',
    description: "Met at Hack the Bay 2024. We've shipped four hackathon projects together.",
    traits: [{ text: 'Hates long meetings', sentiment: 'dislikes', object: 'long meetings', category: 'work' }, { text: 'Send him obscure sci-fi', sentiment: 'likes', object: 'obscure sci-fi', category: 'gifts' }, { text: 'Drinks his coffee black', sentiment: 'fact', object: 'black coffee', category: 'food' }],
    contacts: [email('linus', 'lanternfish.example'), phone(5)], socials: [{ platform: 'GitHub', handle: 'linusbuilds' }, { platform: 'X', handle: 'linus_ships' }], newsPull: true, ...linked('demo-linus-engelbart') }),
  person({ id: 't-frances', firstName: 'Frances', lastName: 'Kernighan', type: 'close_friend', value: 8, gravity: 3.5, role: 'Pastry chef, opening her own bakery',
    traits: [{ text: 'Loves frosting', sentiment: 'likes', object: 'frosting', category: 'food' }, { text: 'Allergic to walnuts', sentiment: 'dislikes', object: 'walnuts', category: 'health' }, { text: 'Always wanted her own shop', sentiment: 'fact', object: 'her own shop', category: 'work' }],
    contacts: [email('frances.k', 'gmail.example'), phone(6)], socials: [{ platform: 'Instagram', handle: 'sugarandsyntax' }], ...linked('demo-frances-kernighan') }),
  person({ id: 't-katherine', firstName: 'Katherine', lastName: 'Wirth', type: 'close_friend', value: 7.5, gravity: 5, role: 'Data scientist at Brightline Health', dob: '1991-12-07', dobInDays: 7,
    traits: [{ text: 'Loves blue hydrangeas', sentiment: 'likes', object: 'blue hydrangeas', category: 'gifts' }, { text: 'Reads on trains', sentiment: 'likes', object: 'reading', category: 'hobbies' }],
    contacts: [email('kwirth', 'brightlinehealth.example'), phone(7)], ...linked('demo-katherine-wirth') }),
  person({ id: 't-edsger', firstName: 'Edsger', lastName: 'Liskov', type: 'friend', value: 6, gravity: 5, role: 'Security engineer at Ironbark Security',
    traits: [{ text: 'Hates spiders', sentiment: 'dislikes', object: 'spiders', category: 'other' }], contacts: [email('edsger', 'ironbark.example')], ...linked('demo-edsger-liskov') }),
  person({ id: 't-peter', firstName: 'Peter', lastName: 'Lampson', type: 'friend', value: 6.5, placeId: 't-climbing', role: 'Staff engineer at Stripe',
    traits: [{ text: 'Hiked the Pacific Crest Trail', sentiment: 'fact', object: 'Pacific Crest Trail', category: 'travel' }], contacts: [phone(8)], ...linked('demo-peter-lampson') }),
  person({ id: 't-cynthia', firstName: 'Cynthia', lastName: 'Norvig', type: 'friend', value: 5, placeId: 't-climbing', role: 'Robotics engineer', contacts: [email('cyn', 'willowrobotics.example')], ...linked('demo-cynthia-norvig') }),
  person({ id: 't-seymour', firstName: 'Seymour', lastName: 'Kilby', type: 'friend', value: 5.5, placeId: 't-hackathon', role: 'ML engineer at Quarry AI', description: 'Hack the Bay teammate.', socials: [{ platform: 'GitHub', handle: 'skilby' }], ...linked('demo-seymour-kilby') }),
  person({ id: 't-brendan', firstName: 'Brendan', lastName: 'Hinton', type: 'friend', value: 5.5, role: 'Developer advocate', contacts: [phone(9)], ...linked('demo-brendan-hinton') }),
  person({ id: 't-anita', firstName: 'Anita', lastName: 'Furber', type: 'acquaintance', value: 3, role: 'Landscape architect' }),
  // work
  person({ id: 't-radia', firstName: 'Radia', lastName: 'Knuth', type: 'coworker', value: 7, gravity: 7, placeId: 't-northwind', role: 'Head of Partnerships, ex-VC',
    traits: [{ text: 'Still angel invests on the side', sentiment: 'fact', object: 'angel investing', category: 'work' }, { text: 'Lives in Seattle, WA', sentiment: 'fact', object: 'Seattle', category: 'travel', asOf: '2022-03-01' }], contacts: [email('radia', 'northwindlabs.example'), phone(10)], ...linked('demo-radia-knuth') }),
  person({ id: 't-fernando', firstName: 'Fernando', lastName: 'Hamilton', type: 'coworker', value: 6, placeId: 't-northwind', role: 'Senior software engineer', contacts: [email('fernando', 'northwindlabs.example')], ...linked('demo-fernando-hamilton') }),
  person({ id: 't-sophie', firstName: 'Sophie', lastName: 'Kahn', type: 'coworker', value: 5.5, placeId: 't-northwind', role: 'Product designer', contacts: [email('sophie', 'northwindlabs.example')], ...linked('demo-sophie-kahn') }),
  person({ id: 't-daphne', firstName: 'Daphne', lastName: 'Tesler', type: 'coworker', value: 5, placeId: 't-northwind', role: 'Engineering manager' }),
  // Matched to a Tela profile but not connected yet: the "They're on Tela" chip.
  person({ id: 't-bob', firstName: 'Bob', lastName: 'Moler', type: 'coworker', value: 5, placeId: 't-northwind', role: 'Data scientist', contacts: [email('bob.moler', 'northwindlabs.example')], linkStatus: 'suggested', linkedUid: 'demo-bob-moler' }),
  person({ id: 't-mary', firstName: 'Mary', lastName: 'Sutherland', type: 'mentor', value: 6.5, gravity: 7.5, role: 'VP of Engineering at Stripe', description: 'Mentored you through your first manager year.', contacts: [email('mary.s', 'gmail.example')], ...linked('demo-mary-sutherland') }),
  person({ id: 't-raj', firstName: 'Raj', lastName: 'Booth', type: 'client', value: 4, role: 'Operations lead at Copperleaf Pay', contacts: [email('raj', 'copperleafpay.example')], ...linked('demo-raj-booth') }),
  // community
  person({ id: 't-juris', firstName: 'Juris', lastName: 'Abelson', type: 'classmate', value: 4, placeId: 't-stanford', role: 'Research scientist at Meta', ...linked('demo-juris-abelson') }),
  person({ id: 't-shafi', firstName: 'Shafi', lastName: 'Conway', type: 'acquaintance', value: 3, gravity: 6.5, placeId: 't-neurips', role: 'Cryptography researcher', description: 'Talked for ten minutes at a poster session.', ...linked('demo-shafi-conway') }),
  person({ id: 't-yann', firstName: 'Yann', lastName: 'Moler', type: 'acquaintance', value: 2.5, placeId: 't-neurips', role: 'PhD student' }),
  person({ id: 't-kathleen', firstName: 'Kathleen', lastName: 'Gosling', type: 'neighbor', value: 3.5, role: 'Veterinarian', description: 'Two doors down; watches the cat.' }),
  person({ id: 't-ilya', firstName: 'Ilya', lastName: 'Hassabis', type: 'linkedin', value: 0.5, gravity: 6, placeId: 't-linkedin', hidden: true, role: 'Product manager at Google', ...linked('demo-ilya-hassabis') }),
]

/** How your linked contacts rate you (docs/07 §2 for the story ones). */
export const TEMPLATE_IN_RATINGS: Readonly<Record<string, number>> = {
  'demo-family-hedy': 10,
  'demo-family-vint': 9.5,
  'demo-family-ada': 9,
  'demo-linus-engelbart': 9,
  'demo-frances-kernighan': 8,
  'demo-katherine-wirth': 7,
  'demo-edsger-liskov': 6,
  'demo-peter-lampson': 6,
  'demo-cynthia-norvig': 5,
  'demo-seymour-kilby': 5.5,
  'demo-brendan-hinton': 5,
  'demo-radia-knuth': 6,
  'demo-fernando-hamilton': 5.5,
  'demo-sophie-kahn': 5,
  'demo-mary-sutherland': 6,
  'demo-raj-booth': 3.5,
  'demo-juris-abelson': 4,
  'demo-shafi-conway': 2,
}

/**
 * Someone on Tela who isn't on your map, findable with Find on Tela (4 facts: name, email, phone,
 * birthday). Picked 4 links from Sergey Brin, so adding them can't shorten the Reach story.
 */
export const FINDABLE = { uid: 'demo-steve-sutskever', email: 'steve@juniperatlas.example', phones: ['+15105550142'], dob: '1987-06-21' } as const

/** Tela users who already have "you" on their map (the Inbox on entry), and how they describe you. */
export const PENDING_REQUESTS = [
  { uid: 'demo-jean-postel', type: 'coworker' },
  { uid: 'demo-ivan-goldberg', type: 'friend' },
  { uid: 'demo-lynn-backus', type: 'mentor' },
  { uid: 'demo-karen-metcalfe', type: 'acquaintance' },
] as const
