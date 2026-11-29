import type { LifeEvent } from './types.ts'

/**
 * Milestones from the story cast that reach the judge's News Pull (doc 07 §4 "History").
 * No fabricated press articles attributed to real outlets: these are Tela posts.
 */
export const LIFE_EVENTS: readonly LifeEvent[] = [
  {
    id: 'le-frances-bakery',
    uid: 'demo-frances-kernighan',
    daysAgo: 4,
    headline: 'Opened her own bakery, Sugar & Syntax, on Grand Avenue in Oakland',
    kind: 'business',
    major: false,
    trait: { text: 'Owns a bakery, Sugar & Syntax', sentiment: 'fact', object: 'bakery owner', category: 'work' },
  },
  {
    id: 'le-ada-engaged',
    uid: 'demo-family-ada',
    daysAgo: 1,
    headline: 'Got engaged to Jordan after six years together',
    kind: 'engaged',
    major: true,
    trait: { text: 'Engaged to Jordan', sentiment: 'fact', object: 'engaged', category: 'family' },
  },
  {
    id: 'le-radia-austin',
    uid: 'demo-radia-knuth',
    daysAgo: 9,
    headline: 'Moved to Austin to open the company’s new Texas office',
    kind: 'moved',
    major: true,
    trait: { text: 'Lives in Austin, TX', sentiment: 'fact', object: 'Austin', category: 'travel' },
  },
  {
    id: 'le-mary-vp',
    uid: 'demo-mary-sutherland',
    daysAgo: 3,
    headline: 'Promoted to VP of Engineering',
    kind: 'new_job',
    major: true,
    trait: { text: 'VP of Engineering', sentiment: 'fact', object: 'VP of Engineering', category: 'work' },
  },
  {
    id: 'le-linus-beta',
    uid: 'demo-linus-engelbart',
    daysAgo: 6,
    headline: 'Launched the public beta of his new startup, Lattice Notes',
    kind: 'business',
    major: false,
    trait: { text: 'Founder of Lattice Notes', sentiment: 'fact', object: 'startup founder', category: 'work' },
  },
  {
    id: 'le-peter-marathon',
    uid: 'demo-peter-lampson',
    daysAgo: 12,
    headline: 'Finished his first marathon in 3:58',
    kind: 'achievement',
    major: false,
    trait: { text: 'Runs marathons', sentiment: 'likes', object: 'marathons', category: 'hobbies' },
  },
  {
    id: 'le-edsger-talk',
    uid: 'demo-edsger-liskov',
    daysAgo: 15,
    headline: 'Gave a talk on formal verification at Strange Loop',
    kind: 'talk',
    major: false,
  },
]
