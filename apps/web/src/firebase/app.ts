import { initializeApp } from 'firebase/app'
import {
  initializeAppCheck,
  ReCaptchaEnterpriseProvider,
  ReCaptchaV3Provider,
} from 'firebase/app-check'
import { connectAuthEmulator, getAuth } from 'firebase/auth'
import { connectFunctionsEmulator, getFunctions } from 'firebase/functions'
import {
  APP_CHECK,
  EMULATOR_HOST,
  EMULATOR_PORTS,
  FUNCTIONS_REGION,
  USE_EMULATORS,
  firebaseOptions,
} from './config.ts'

export const app = initializeApp(firebaseOptions)

// App Check protects Functions and AI Logic from abuse. On localhost against a real
// project, the debug provider prints a token to register in the console.
if (!USE_EMULATORS && APP_CHECK) {
  if (import.meta.env.DEV) self.FIREBASE_APPCHECK_DEBUG_TOKEN = true
  initializeAppCheck(app, {
    provider:
      APP_CHECK.provider === 'enterprise'
        ? new ReCaptchaEnterpriseProvider(APP_CHECK.siteKey)
        : new ReCaptchaV3Provider(APP_CHECK.siteKey),
    isTokenAutoRefreshEnabled: true,
  })
}

export const auth = getAuth(app)
export const functions = getFunctions(app, FUNCTIONS_REGION)

if (USE_EMULATORS) {
  connectAuthEmulator(auth, `http://${EMULATOR_HOST}:${EMULATOR_PORTS.auth}`, { disableWarnings: true })
  connectFunctionsEmulator(functions, EMULATOR_HOST, EMULATOR_PORTS.functions)
}
