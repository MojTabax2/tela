/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_USE_EMULATORS?: string
  readonly VITE_FIREBASE_API_KEY?: string
  readonly VITE_FIREBASE_AUTH_DOMAIN?: string
  readonly VITE_FIREBASE_PROJECT_ID?: string
  readonly VITE_FIREBASE_STORAGE_BUCKET?: string
  readonly VITE_FIREBASE_MESSAGING_SENDER_ID?: string
  readonly VITE_FIREBASE_APP_ID?: string
  readonly VITE_RECAPTCHA_ENTERPRISE_SITE_KEY?: string
  readonly VITE_RECAPTCHA_V3_SITE_KEY?: string
  readonly VITE_CLOUD_MODEL?: string
  readonly VITE_DEMO_WORLD?: string
  readonly VITE_AI_INSIGHTS_DEFAULT?: string
  readonly VITE_FCM_VAPID_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}

// App Check debug token switch for local development.
declare var FIREBASE_APPCHECK_DEBUG_TOKEN: boolean | string | undefined
