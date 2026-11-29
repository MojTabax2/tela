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

### Status (Nov 28)
- [x] Project `tela-be8bc` on **Blaze**. CLI logged in. `prod` alias in `.firebaserc`
- [x] Web app "Tela Web" registered. Its config is in `apps/web/.env.production.local` (gitignored)
- [x] Authentication (Google + Anonymous), AI Logic (Gemini Developer API, **App Check enforced**)
- [x] App Check: Tela Web registered with **Fraud Defense** (formerly reCAPTCHA Enterprise). The site key is in `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`; the key allows `tela-be8bc.web.app`, `tela-be8bc.firebaseapp.com` and `localhost` (score-based)
- [x] Firestore **`(default)`** and **`demo`**, both Standard edition in `nam5`. Rules and indexes deployed to both
- [x] Functions deployed (`setWorldV1`), container-image cleanup policy set (images older than 1 day are deleted)
- [x] Hosting deployed: https://tela-be8bc.web.app (`index.html` is `no-cache`, so deploys show up immediately)
- [ ] Signed-in check on the live site in a normal browser (see "Live check" below)
- Note: a third database, `tela` (empty, `nam5`), was created by mistake in the console. Nothing uses it; delete it any time in Firestore → Databases

### The project lives in a Workspace organization: what that changes
Workspace orgs are "secure by default", which changed two Firebase defaults. Both are handled:

1. **No automatic Editor role for the default compute service account**, so Functions failed to build. Granted to `550146845284-compute@developer.gserviceaccount.com`: Cloud Build Service Account (build), Firebase Authentication Admin (`setWorldV1` sets the world claim), Cloud Datastore User (Functions use Firestore):
   ```powershell
   foreach ($role in "roles/cloudbuild.builds.builder","roles/firebaseauth.admin","roles/datastore.user") { gcloud projects add-iam-policy-binding tela-be8bc --member="serviceAccount:550146845284-compute@developer.gserviceaccount.com" --role=$role --condition=None }
   ```
2. **Domain restricted sharing** (`iam.allowedPolicyMemberDomains`) blocks the public invoker grant Firebase normally adds to callables, so they answered 403 before running. Fix: `scripts/open-callables.mjs` turns off Cloud Run's invoker IAM check on functions labeled `deployment-callable=true` only. Each callable still checks Firebase Auth and App Check itself. It runs automatically as the Functions `postdeploy` hook, so **deploying Functions needs `gcloud` signed in** (`gcloud auth login`). This machine's gcloud default project is another project, so the script always passes `--project`. By hand:
   ```powershell
   node scripts/open-callables.mjs tela-be8bc
   ```
   Event-triggered and scheduled functions (G1+) keep their IAM check on purpose. Callables are declared `invoker: "private"` (functions/src/config.ts), which stops the public grant on **updates**. On **create**, firebase-tools still tries `allUsers` for every callable and ignores the option, so the first deploy of a new callable ends with "Failed to set invoker" (org policy). The function is created anyway: **run the deploy once more**. It goes through as an update, and the hook opens the new callables.

### App Check notes
- Fraud Defense pricing: free up to 10,000 assessments per month per organization, then a flat $8 up to 100,000. App Check creates one assessment per token refresh (about twice an hour per active browser), so a hackathon audience stays far inside the free tier. ([billing](https://docs.cloud.google.com/recaptcha/docs/billing-information), [tiers](https://docs.cloud.google.com/recaptcha/docs/compare-tiers))
- Automated browsers score as bots and get "App attestation failed". That's expected, not a bug. To test from automation or from `npm run dev` against the real project, register a **debug token** (App Check → Apps → Tela Web → ⋮ → Manage debug tokens). Dev builds print one in the console.
- AI Logic enforces App Check, so AI calls from a browser that fails attestation fail too.

### Live check (a minute, in your normal browser)
1. Open https://tela-be8bc.web.app → Continue with Google.
2. Me → type a name → Save.
3. Turn on Demo mode (the page reloads) → save a different name → turn it off again (your first name is back).
4. Open `/dev/ai` → run the hello task (and the private task if on-device AI is enabled).

### Console steps (reference: how the project was set up)
1. **Authentication** → Get started → enable **Google** and **Anonymous**.
2. **Firestore Database** → create `(default)` in **Production mode**, location **`nam5`**. The location is permanent. (`demo` is created from the CLI: `npx firebase firestore:databases:create demo --location=nam5 --project prod`.)
3. **AI Logic** → Get started → **Gemini Developer API**.
4. **App Check** → register the web app with **Fraud Defense**: create a score-based key for the three domains above, then put its site key in `VITE_RECAPTCHA_ENTERPRISE_SITE_KEY`. (reCAPTCHA v3 also works: register with "reCAPTCHA" plus the secret key, and use `VITE_RECAPTCHA_V3_SITE_KEY` instead.)
5. **Plan:** Blaze (needed for Functions and the second database).

### What Spark can and can't do for Tela

| Works on Spark | Needs Blaze |
|---|---|
| Hosting, Auth, Firestore `(default)`, AI Logic (Gemini Developer API + on-device), App Check with reCAPTCHA v3, FCM | **Cloud Functions** (all server logic: world switching, Reach, matching, projections, reminders, crush) · **the second `demo` database** · Secret Manager (HMAC pepper) · paid image models (portraits) |

Blaze keeps the same free quotas. At hackathon scale the expected bill is cents to about $1/month: small charges for function container storage and usage of the `demo` database, which gets no free quota. Set a budget alert (Google Cloud → Billing → Budgets & alerts, e.g. $5). Alerts notify; they don't cap spending.

## Demo world

Seed (or re-seed) the real `demo` database. Only ever writes to `demo`; `--wipe` replaces the synthetic world but never a judge's own demo profile or map:
```powershell
node scripts/demo-seed.mjs --project tela-be8bc --database demo --wipe --gcloud-token
```
`--gcloud-token` uses your `gcloud auth login` session (the Workspace reauth policy rejects application-default credentials). Check the fixture's story first with `node scripts/demo-check.mjs`.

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

Web build flag (`apps/web/.env.production`, committed; rebuild + redeploy Hosting after a change):

| Flag | Now | Meaning |
|---|---|---|
| `VITE_AI_INSIGHTS_DEFAULT` | `true` | Default of Me → "Show how Tela's AI works" (badges, on-device card, AI activity). **Set `false` after judging**; users can still turn it on themselves |

Values for the real project live in `functions/.env.prod` (committed; flags only, never secrets). Change one (e.g. `DEMO_DEFAULT_ON=true`), then redeploy Functions.
