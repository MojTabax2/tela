import { deleteField, doc, onSnapshot, serverTimestamp, setDoc, type Firestore, type Unsubscribe } from 'firebase/firestore'
import { displayName, OnboardingInput, ProfileDetails, ProfileDoc, ProfileFact } from '@tela/core'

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

/** Saves the rest of your profile (Me). The display name follows first + last. */
export async function saveProfileDetails(
  db: Firestore,
  uid: string,
  details: ProfileDetails,
  extra: { dob?: string; fact?: ProfileFact } = {},
): Promise<void> {
  const data = ProfileDetails.parse(details)
  await setDoc(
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
      name: displayName(data.firstName, data.lastName),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
}
