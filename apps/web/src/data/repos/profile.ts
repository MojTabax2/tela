import { doc, onSnapshot, serverTimestamp, setDoc, type Firestore, type Unsubscribe } from 'firebase/firestore'
import { OnboardingInput, ProfileDoc } from '@tela/core'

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
      emailVerified,
      onboarded: true,
      onboardedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    },
    { merge: true },
  )
}
