# Setup: local development and the real Firebase project

## 1. Local (emulators, no cloud needed)

Prerequisites:
- **Node 22+**
- **JDK 21+**. The Firestore emulator refuses older Java. This machine had Java 11.
  ```powershell
  winget install EclipseAdoptium.Temurin.21.JDK
  ```
  Then open a new terminal and check:
  ```powershell
  java -version
  ```

Install and run:
```powershell
npm install
```
```powershell
Copy-Item apps/web/.env.example apps/web/.env.local
```
```powershell
npm run emulators
```
In a second terminal:
```powershell
npm run dev
```

Open http://localhost:5173. Useful routes: `/me` (profile + Demo mode toggle) and `/dev/ai` (AI lab: badge, router, activity log).

Emulator mode uses the `demo-tela` project id. AI Logic has no emulator, so AI calls fail locally (the router and activity log still show the routing decision) until you point the app at the real project (§2).

Checks:
```powershell
npm run typecheck
```
```powershell
npm test
```
```powershell
npm run test:rules
```
(`test:rules` needs JDK 21.)

## 2. The real Firebase project (one-time, about 20 minutes)

1. **Sign in to the CLI:**
   ```powershell
   npx firebase login
   ```
2. **Create the project** at https://console.firebase.google.com (e.g. "Tela"). Google Analytics is optional.
3. **Upgrade to Blaze** (needed for Functions, Secret Manager and the second database). **Set a budget alert right away** (e.g. $10/month) under Google Cloud → Billing → Budgets & alerts.
4. **Firestore:** create the `(default)` database (production mode, location `nam5` or nearest). Then create the demo database in the **same location**:
   ```powershell
   npx firebase firestore:databases:create demo --location=nam5 --project <your-project-id>
   ```
5. **Authentication:** enable the **Google** and **Anonymous** providers.
6. **AI Logic:** console → AI Logic → Get started → **Gemini Developer API**.
7. **App Check:** register the web app with **reCAPTCHA Enterprise** (key allowed on `<project>.web.app` and `<project>.firebaseapp.com`). AI Logic enforces App Check. Callables enforce it outside the emulator.
   For localhost against the real project, run the app once, copy the **App Check debug token** printed in the browser console, and add it under App Check → Apps → Manage debug tokens.
8. **Register the web app** (Project settings → Your apps → Web) and put its config in **`apps/web/.env.production.local`** (used by `vite build`):
   ```
   VITE_USE_EMULATORS=false
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=...
   VITE_FIREBASE_PROJECT_ID=...
   VITE_FIREBASE_STORAGE_BUCKET=...
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   VITE_RECAPTCHA_ENTERPRISE_SITE_KEY=...
   ```
   To run the dev server against the real project instead of emulators, put the same values in `.env.local` with `VITE_USE_EMULATORS=false`.
9. **Add the CLI alias** (emulators keep using `demo-tela`, and deploys always target `prod`):
   ```powershell
   npx firebase use --add
   ```
   Pick the project and name the alias `prod`.
10. **Deploy** (Hosting, Functions, rules for both databases, indexes):
    ```powershell
    npm run deploy
    ```
11. **Verify** in a clean Chrome profile: sign in → `/me` → toggle Demo mode on and off → `/dev/ai` → "Say hello" (cloud or on-device badge) → "Structure trait".
    For on-device: Chrome 139+, enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, restart Chrome, and click "Enable private on-device AI".

## Feature flags (Functions params)

| Param | Default | Meaning |
|---|---|---|
| `DEMO_WORLD` | `true` | Demo mode exists. Set `false` at teardown |
| `DEMO_DEFAULT_ON` | `false` | New accounts start in Demo mode. Set `true` for the judging window |

Override per project in `functions/.env.prod` (e.g. `DEMO_DEFAULT_ON=true`), then redeploy Functions.
