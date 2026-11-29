import {
  connectFirestoreEmulator,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  type Firestore,
} from 'firebase/firestore'
import { DATABASE_ID, type World } from '@tela/core'
import { app } from '../firebase/app.ts'
import { EMULATOR_HOST, EMULATOR_PORTS, USE_EMULATORS } from '../firebase/config.ts'

/**
 * The ONLY place the web app picks a Firestore database. Everything else asks
 * for the current world's handle through `useDb()` / `firestoreFor()`.
 *
 * - real → the (default) database, with an offline IndexedDB cache.
 * - demo → the "demo" database, memory cache only, so no synthetic data is left
 *   on the device after the demo world is torn down.
 */
const instances = new Map<World, Firestore>()

export function firestoreFor(world: World): Firestore {
  const existing = instances.get(world)
  if (existing) return existing

  const db = initializeFirestore(
    app,
    {
      // Optional fields left undefined are simply not written.
      ignoreUndefinedProperties: true,
      localCache:
        world === 'real'
          ? persistentLocalCache({ tabManager: persistentMultipleTabManager() })
          : memoryLocalCache(),
    },
    DATABASE_ID[world],
  )
  if (USE_EMULATORS) connectFirestoreEmulator(db, EMULATOR_HOST, EMULATOR_PORTS.firestore)
  instances.set(world, db)
  return db
}
