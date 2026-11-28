import {
  doc,
  onSnapshot,
  serverTimestamp,
  setDoc,
  type Firestore,
  type Unsubscribe,
} from 'firebase/firestore'

/** Minimal profile repository for G0 (proves per-world writes). G1 adds the full profile. */
export interface ProfileDoc {
  displayName?: string
}

export function watchProfile(
  db: Firestore,
  uid: string,
  onChange: (profile: ProfileDoc | null) => void,
): Unsubscribe {
  return onSnapshot(doc(db, 'users', uid), (snap) => {
    onChange(snap.exists() ? (snap.data() as ProfileDoc) : null)
  })
}

export async function saveDisplayName(db: Firestore, uid: string, displayName: string): Promise<void> {
  await setDoc(
    doc(db, 'users', uid),
    { displayName: displayName.trim(), updatedAt: serverTimestamp() },
    { merge: true },
  )
}
