import type { FirebaseOptions } from 'firebase/app'

const env = import.meta.env

/** Local development against the Emulator Suite (Auth, Firestore, Functions). */
export const USE_EMULATORS = env.VITE_USE_EMULATORS === 'true'

function required(name: keyof ImportMetaEnv, emulatorFallback: string): string {
  const value = env[name]
  if (value) return value
  if (USE_EMULATORS) return emulatorFallback
  throw new Error(`Missing ${name}. Copy apps/web/.env.example to .env.local and fill it in.`)
}

export const firebaseOptions: FirebaseOptions = {
  apiKey: required('VITE_FIREBASE_API_KEY', 'demo-api-key'),
  authDomain: required('VITE_FIREBASE_AUTH_DOMAIN', 'demo-tela.firebaseapp.com'),
  // "demo-" project ids tell the emulators no real project is involved.
  projectId: required('VITE_FIREBASE_PROJECT_ID', 'demo-tela'),
  storageBucket: env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: required('VITE_FIREBASE_APP_ID', '1:000000000000:web:0000000000000000'),
}

/**
 * App Check provider. reCAPTCHA v3 works on the free Spark plan; Enterprise is
 * Google's recommendation once billing is on. Set one site key, not both.
 */
export const APP_CHECK =
  env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY
    ? ({ provider: 'enterprise', siteKey: env.VITE_RECAPTCHA_ENTERPRISE_SITE_KEY } as const)
    : env.VITE_RECAPTCHA_V3_SITE_KEY
      ? ({ provider: 'v3', siteKey: env.VITE_RECAPTCHA_V3_SITE_KEY } as const)
      : null

/** Cloud model used by AI Logic for cloud tasks and fallbacks. */
export const CLOUD_MODEL = env.VITE_CLOUD_MODEL || 'gemini-3.5-flash-lite'

/** Whether to show the Demo mode toggle. The server's DEMO_WORLD flag is the real gate. */
export const DEMO_WORLD_ENABLED = env.VITE_DEMO_WORLD !== 'false'

/**
 * Default for Me → "Show how Tela's AI works" (badges + AI activity). On during the
 * judging period so judges see the hybrid AI without looking for it; set it to false
 * afterwards (apps/web/.env.production) and users see no AI plumbing unless they opt in.
 */
export const AI_INSIGHTS_DEFAULT = env.VITE_AI_INSIGHTS_DEFAULT === 'true'

export const FUNCTIONS_REGION = 'us-central1'

export const EMULATOR_HOST = '127.0.0.1'
export const EMULATOR_PORTS = { auth: 9099, firestore: 8080, functions: 5001 } as const

/** Web push (FCM): the public VAPID key from Firebase console → Cloud Messaging → Web Push certificates. Push stays off without it. */
export const FCM_VAPID_KEY = USE_EMULATORS ? '' : (env.VITE_FCM_VAPID_KEY ?? '')
