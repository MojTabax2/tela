import {
  collection,
  deleteField,
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  writeBatch,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'
import { displayName, MapNode, NodeTrait, OnboardingInput, ProfileDetails, ProfileDoc, ProfileFact, ProfilePost } from '@tela/core'

export type { ProfileDoc }

/** Live profile (users/{uid}); null when it doesn't exist yet. */
export function watchProfile(
  db: Firestore,
  uid: string,
  onChange: (profile: ProfileDoc | null) => void,
  onError: (error: Error) => void,
): Unsubscribe {
  return onSnapshot(
    doc(db, 'users', uid),
    (snap) => {
      if (!snap.exists()) return onChange(null)
      const parsed = ProfileDoc.safeParse(snap.data())
      onChange(parsed.success ? parsed.data : {})
    },
    onError,
  )
}

/**
 * Completes the profile gate. `emailVerified` may only be true when the sign-in
 * provider verified exactly this address (the rules check the token too).
 */
export async function completeOnboarding(
  db: Firestore,
  uid: string,
  input: OnboardingInput,
  emailVerified: boolean,
): Promise<void> {
  const data = OnboardingInput.parse(input)
  await setDoc(
    doc(db, 'users', uid),
    {
      ...data,
      name: displayName(data.firstName, data.lastName),
      emailVerified,
      onboarded: true,
      onboardedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
}

/** What saving your profile should do to the workplace on your map. */
export type WorkplaceAction =
  | { kind: 'none' }
  /** Add your workplace as a place node (first time, or a new job). */
  | { kind: 'create'; company: string; title?: string | undefined }
  /** Same place, corrected name. */
  | { kind: 'rename'; nodeId: string; company: string }
  /** A place with that name is already on your map: link to it instead of duplicating. */
  | { kind: 'adopt'; nodeId: string }

/**
 * Saves the rest of your profile (Me) and keeps your workplace on the map, atomically.
 * The display name follows first + last.
 */
export async function saveProfileDetails(
  db: Firestore,
  uid: string,
  details: ProfileDetails,
  extra: { dob?: string; fact?: ProfileFact } = {},
  workplace: WorkplaceAction = { kind: 'none' },
): Promise<void> {
  const data = ProfileDetails.parse(details)
  const batch = writeBatch(db)
  let workNodeId: string | undefined
  if (workplace.kind === 'create') {
    const ref = doc(collection(db, 'users', uid, 'nodes'))
    batch.set(ref, {
      ...MapNode.parse({
        kind: 'place',
        type: 'work',
        name: workplace.company,
        value: 7,
        description: workplace.title ? `Where you work as ${workplace.title}.` : 'Where you work.',
        source: 'profile',
      }),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    })
    workNodeId = ref.id
  } else if (workplace.kind === 'rename') {
    batch.update(doc(db, 'users', uid, 'nodes', workplace.nodeId), { name: workplace.company, updatedAt: serverTimestamp() })
  } else if (workplace.kind === 'adopt') {
    workNodeId = workplace.nodeId
  }
  batch.set(
    doc(db, 'users', uid),
    {
      ...data,
      // Cleared optional fields are removed (never null), so the profile always parses.
      lastName: data.lastName || deleteField(),
      city: data.city || deleteField(),
      school: data.school || deleteField(),
      bio: data.bio || deleteField(),
      work: data.work?.company || data.work?.title ? data.work : deleteField(),
      ...extra,
      ...(workNodeId ? { workNodeId } : {}),
      name: displayName(data.firstName, data.lastName),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
  await batch.commit()
}

/** Your own news posts (the whole list; ≤ 20). Functions share live ones with your confirmed connections. */
export async function savePosts(db: Firestore, uid: string, posts: ProfilePost[]): Promise<void> {
  await setDoc(doc(db, 'users', uid), { posts: posts.map((p) => ProfilePost.parse(p)), updatedAt: serverTimestamp() }, { merge: true })
}

/** Keeps an expired post as one of your traits (dated) and removes the post. */
export async function keepPostAsTrait(db: Firestore, uid: string, profile: ProfileDoc | null, post: ProfilePost, text: string): Promise<void> {
  const trait = NodeTrait.parse({ text, sentiment: 'fact', category: post.category ?? 'other', asOf: post.date, source: 'news' })
  await setDoc(
    doc(db, 'users', uid),
    { traits: [...(profile?.traits ?? []), trait], posts: (profile?.posts ?? []).filter((p) => p.id !== post.id), updatedAt: serverTimestamp() },
    { merge: true },
  )
}

/** Which details people who know you can find you by. */
export async function setFindable(db: Firestore, uid: string, findable: Record<string, boolean>): Promise<void> {
  await setDoc(doc(db, 'users', uid), { findable, updatedAt: serverTimestamp() }, { merge: true })
}
