# Setup: local development and the real Firebase project

Firebase project: **`tela-be8bc`** (CLI alias `prod`). Local emulators use `demo-tela`.
Every command targets Tela explicitly (`--project prod` / `tela-be8bc`). No other project on the account is touched.

## 1. Local (emulators, no cloud needed)

Prerequisites:
- **Node 22+**
- **JDK 21+**. The Firestore emulator refuses older Java (this machine has Java 11).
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

Open http://localhost:5173. Useful routes: `/me` (profile + Demo mode toggle) and `/dev/ai` (AI lab).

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

The Firestore emulator serves both `(default)` and `demo`, but it doesn't apply per-database rules files, so locally it allows all reads and writes. `npm run test:rules` is what covers the rules, for both worlds.

## 2. The Firebase project

### Done (Nov 28)
- [x] Project created (`tela-be8bc`), on **Blaze**. CLI logged in. `prod` alias in `.firebaserc`
- [x] Web app "Tela Web" registered. Its config is in `apps/web/.env.production.local` (gitignored), including the reCAPTCHA v3 site key
- [x] Authentication (Google + Anonymous), AI Logic (Gemini Developer API)
- [x] Firestore **`(default)`** and **`demo`**, both Standard edition in `nam5`. Rules and indexes deployed to both
- [x] Hosting deployed: https://tela-be8bc.web.app
- Note: a third database, `tela` (empty, `nam5`), was created by mistake in the console. Nothing uses it; delete it any time in Firestore → Databases

### Still open (console only)
1. **Cloud Build roles.** Workspace organizations block the automatic Editor grant to the default compute service account, so Functions fail to build ("missing permission on the build service account"). Grant three roles to `550146845284-compute@developer.gserviceaccount.com`: Cloud Build Service Account (to build), Firebase Authentication Admin (`setWorldV1` sets the world claim), Cloud Datastore User (Functions read and write Firestore). With gcloud, always naming the project (the machine's gcloud default is another project):
   ```powershell
   gcloud auth login
   ```
   ```powershell
   foreach ($role in "roles/cloudbuild.builds.builder","roles/firebaseauth.admin","roles/datastore.user") { gcloud projects add-iam-policy-binding tela-be8bc --member="serviceAccount:550146845284-compute@developer.gserviceaccount.com" --role=$role --condition=None }
   ```
   Or in the console: IAM & Admin → IAM (project `tela-be8bc`) → Grant access → that principal → the three roles.
2. **App Check registration.** The token exchange answers "App not registered" for `Tela Web`. Firebase console → App Check → Apps → Tela Web → **reCAPTCHA** (v3, not Enterprise) → paste the reCAPTCHA **secret key** → Save. Leave enforcement off until the Monitoring tab shows verified requests.

### Console steps (reference: how the project was set up)
1. **Authentication** → Get started → enable **Google** and **Anonymous**. *(Until then, sign-in shows `auth/configuration-not-found`.)*
2. **Firestore Database** → Create database → **Production mode**, location **`nam5` (United States)** unless you want somewhere closer. The location is permanent.
3. **AI Logic** → Get started → **Gemini Developer API** (works on Spark). If it offers to enforce App Check, skip enforcement until step 4 is done.
4. **App Check** (free option on Spark):
   - Create a **reCAPTCHA v3** key at https://www.google.com/recaptcha/admin for domains `tela-be8bc.web.app`, `tela-be8bc.firebaseapp.com` and `localhost`.
   - In the Firebase console → App Check, register the web app with that key (paste the **secret key** there).
   - Give the **site key** to Claude, or put it in `VITE_RECAPTCHA_V3_SITE_KEY` in `apps/web/.env.production.local`.
5. **Plan:** stay on Spark or upgrade to Blaze (see below).

### What Spark can and can't do for Tela

| Works on Spark | Needs Blaze |
|---|---|
| Hosting, Auth, Firestore `(default)`, AI Logic (Gemini Developer API + on-device), App Check with reCAPTCHA v3, FCM | **Cloud Functions** (all server logic: world switching, Reach, matching, projections, reminders, crush) · **the second `demo` database** · Secret Manager (HMAC pepper) · paid image models (portraits) |

Blaze keeps the same free quotas. At hackathon scale the expected bill is cents to about $1/month: small charges for function container storage and usage of the `demo` database, which gets no free quota. Set a budget alert (Google Cloud → Billing → Budgets & alerts, e.g. $5). Alerts notify; they don't cap spending.

## 3. Deploy

```powershell
npm run deploy
```
This builds everything and deploys Hosting, Functions, and rules and indexes for both databases to `prod`. One part at a time:
```powershell
npx firebase deploy --only hosting --project prod
```
```powershell
npx firebase deploy --only functions --project prod
```
```powershell
npx firebase deploy --only firestore --project prod
```

## Feature flags (Functions params)

| Param | Default | Meaning |
|---|---|---|
| `DEMO_WORLD` | `true` | Demo mode exists. Set `false` at teardown |
| `DEMO_DEFAULT_ON` | `false` | New accounts start in Demo mode. Set `true` for the judging window |

Values for the real project live in `functions/.env.prod` (committed; flags only, never secrets). Change one (e.g. `DEMO_DEFAULT_ON=true`), then redeploy Functions.
