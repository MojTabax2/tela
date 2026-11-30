# 05 — Dev plan: build in gates, ship at any gate

**Hard deadline:** Sun **Nov 30, 2026, 2:00 PM PT** (22:00 UTC).
**Feature freeze:** Nov 30, **10:00 AM PT** (18:00 UTC). After that, only the submission block runs.

Each gate leaves the app **deployed, demoable and submittable**. When a gate is done you choose: continue, or jump straight to the **Submission block** (§S).

| Gate | Theme | Est. focused hours | Cumulative | If you stop here, you submit… |
|---|---|---|---|---|
| G0 | Foundation (scalable skeleton, two worlds) | 2.5 | 2.5 | (not submittable) |
| **D** | **Design research + proposal → your approval** | 1 | 3.5 | (no UI is built before this) |
| **G1** | **My Map + on-device AI** | 4.5 | 8 | 🟡 *Emergency minimum*: a private relationship map with a real hybrid-AI privacy router |
| **G2** | **Demo world + Reach Sergey Brin** | 4.5 | 12.5 | 🟢 ***Recommended minimum***: the full core idea, live on 1,000 fake users |
| G3 | Living map: News Pull + reminders | 3.5 | 16 | 🟢 strongest hybrid story (grounded cloud + private on-device) · ✅ deployed Nov 29 |
| G4 | Network: matching, faint links, backfill, expand | 4 | 20 | 🔵 full P0 · ✅ built Nov 29 |
| G5 | Extras: LinkedIn, crush, smart add, push | 3 | 23 | 🔵 P0 + P1 |
| S | Submission block (fixed) | 3 | 26 | — |
| T | Teardown of the demo world (after judging) | 0.25 | — | — |

Order is chosen by **judging value per hour**: hybrid inference depth (criterion 1) and the core idea (criterion 4) first, breadth later. Structure (G0) is done properly up front because it's cheap now and expensive later (`03-architecture.md` §12).

**At the end of every gate (≈15 min):** `npm run build` → `firebase deploy` → smoke-test the judge path in a **clean Chrome profile** (with and without the on-device flag) → **record a 15–30 s screen clip** of the new feature (so the video is mostly done by the end) → commit + tag `gate-N`.

---

## G0 — Foundation (2.5h)

**Status (Nov 28, night):** everything is deployed. The last "done when" item is one signed-in pass on the live site in a normal browser (`docs/setup.md`, "Live check"). Automated browsers fail App Check by design.

- [x] Firebase project `tela-be8bc` on **Blaze**: Auth (Google + Anonymous), AI Logic (Gemini Developer API, App Check enforced), Hosting
- [x] Firestore **`(default)` + `demo`** in `nam5`, rules and indexes deployed to both. (A stray empty `tela` database also exists; unused, safe to delete)
- [x] **Functions** deployed. Workspace org policies handled: build service-account roles, and callables opened per function by the `postdeploy` hook (`scripts/open-callables.mjs`). An unauthenticated call now reaches the code and gets `UNAUTHENTICATED`
- [x] **App Check** with Fraud Defense (reCAPTCHA Enterprise): key verified (score type, right domains, right project)
- [ ] Signed-in live check in a normal browser
- [x] Monorepo (npm workspaces): `apps/web` (Vite 8, React 19, TS 7), `functions` (esbuild bundle), `packages/core` (pure TS + zod), `tests/rules`. LICENSE (Apache-2.0, MIT until Nov 30). (`packages/seed` arrives in G2.) *Public GitHub repo: pending your OK*
- [x] **`apps/web/src/data/world.ts`** + `functions/src/lib/world.ts` (`dbFor`): the only places that choose a database. `setWorldV1` callable flips the `world` claim (Demo mode toggle, default for first sign-in)
- [x] One rules template → `firestore.rules` + `firestore.demo.rules` (cross-world rejection), wired in `firebase.json`. **18/18 rules tests pass** (`npm run test:rules`, JDK 21)
- [x] **AI router**: `device` / `cloud` / `hybrid` / `grounded` routes, pseudonymizer with local restore, `deviceReady()`, "Enable private on-device AI" with download progress, **inference badge**, AI Activity log (no content stored). 11 unit tests
- [x] AI lab at `/dev/ai`: T0 hello (hybrid) + T1 structure-trait (on-device or redacted cloud)
- [x] Bare shell (routing + auth + Demo toggle in Settings with the disclosure line). **No visual design yet.**
- [x] Smoke-tested on Auth + Functions emulators: guest sign-in → Demo mode on → reload in demo world → off → back to real. AI lab routed the private task to the redacted cloud (2 names removed). It failed only on the placeholder API key, as expected without a real project
- [x] Full emulator suite (Auth + Functions + Firestore): the same user's profile lands in `(default)` in the real world and in `demo` in Demo mode, verified in each database. Fixed: a revoked stored sign-in no longer hangs the app on "Loading…"

**Done when:** the deployed URL signs in, writes to the right database for each world, and a test prompt shows the correct badge on both paths.

## D — Design research + proposal (1h) → needs your OK

- [x] Research: the references in `06-design-direction.md`, plus current renderer versions (react-force-graph-2d 1.29, Sigma.js 4.0, PixiJS 8, Cytoscape 3.35)
- [x] Prototype the riskiest visual on the real renderer (force-graph) with demo-shaped data: value rings, sectors, lit vs faint nodes, the Sergey route lighting up
- [x] Proposal page `docs/design/proposal/index.html`: style tile, **onboarding gate**, live map, Reach route state, HUD panel, node card (incl. **news badge + trait suggestion**), mobile width, renderer table
- [x] **Approved Nov 28: "Constellation", stars = value, sky = sector, react-force-graph-2d behind `GraphView`.**

## G1 — My Map + on-device AI (4.5h) → 🟡 Ship gate

**Status (Nov 28, night):** built, tested and deployed. Verified on the full emulators: guest → onboarding gate (validation, redirect) → empty sky → add a person and a place → card → 12-star map with `adj` entries for all 12. Waiting on a signed-in check of the on-device / cloud AI badges in a normal browser.

- [x] Design tokens (Tailwind 4 `@theme`), self-hosted Inter + JetBrains Mono, Lucide icons, HUD shell, star-field sign-in
- [x] **Onboarding gate** ("Light your star"): name, DOB, email, interesting fact (structured on-device as you type), "Enable private on-device AI". `ProfileGate` redirects to `/onboarding`. Rules validate the profile, back `emailVerified` with the token, and refuse node writes before the gate (36 rules tests). *Moved to G4: the email verification link and per-field findability toggles (they matter only once matching exists)*
- [x] Add/edit **place** (name, type, value, notes, website, social, News Pull)
- [x] Add/edit **person** (connection type + family subtype, through a place, value, notes, traits, email/phone/birthday/social, News Pull). Removing a place detaches its people
- [x] **Value**: type prior → **on-device `suggestValue`** (`{delta, reason}`) → slider (0.5 steps) with the reason and badge
- [x] **On-device `structureTrait`** per trait and for your own fact
- [x] **Pseudonymizer** + redacted cloud fallback for T1 (existing router); AI Activity in the Feed tab
- [x] **Map** (`GraphView`): the approved look (rings, sectors, stars by value, place hexagons, labels that never overlap), node card, star color toggle, "dim below" filter, fit, empty state
- [x] Triggers v1: `adjOnNodeWriteReal` / `adjOnNodeWriteDemo` keep `adj/{uid}` in sync (idempotent; suggested links stay private)
- [x] **Round 2 (your feedback, Nov 29):**
  - App Check fixed: its Fraud Defense config held the wrong key (likely the reCAPTCHA secret), so every token failed. The site key was set via the App Check API, and the exchange now returns 200.
  - **AI invisible:** no badges, errors or activity for users; silent fallbacks; the on-device model downloads after the first click; the value refines itself from notes. The **AI view** switch on Me defaults to `VITE_AI_INSIGHTS_DEFAULT` (on for judging).
  - **First + last name** for you and for every person (older docs upgraded on read).
  - **Richer profile** on Me (phones, extra emails, socials, city, work, school, bio, interests).
  - **Lighting up:** the gold arc around your star, the Me checklist, Feed nudges, "Charted" on cards with the next best field, and the contact box up front in the person form.
  - **Soft unlock:** Reach at 60% + 5 people (always open in the demo world).
- [x] **Round 3 (Nov 29):** socials up front (and weighted higher); workplace on Me becomes or links a work place node (new job vs rename prompt); input checks for names, emails, phones (E.164 via libphonenumber-js, also groundwork for G4 matching), cities, handles (pasted links accepted), websites, birthdays
- [x] **Round 4 (Nov 29): Gravity**, a second private value. Optional `gravity` + "what they do" (`role`), suggested quietly; card readouts; map modes Closeness / Gravity / Both / Sector; "Worth warming up" (gravity ≥ 7, closeness ≤ 4); rules validate it; `adj` carries `g`. Reach scoring with gravity: later (explanations first)

**Done when:** a new real user can build a map of 10+ nodes in `(default)`, with on-device AI suggestions and a visible badge (cloud with redaction when the flag is off).

## G2 — Demo world + Reach Sergey Brin (4.5h) → 🟢 Recommended ship gate

**Status (Nov 29):** Reach engine in core matches the calibration exactly (50.0 / 32.2 / 19.1 / 4.1 / 0.5%, overall 72.6%; ~40 ms on 1,000 people). `enterDemoV1` + `reachV1` written; Reach UI lights the route on your sky and drafts the ask. Seeded: 1,000 synthetic people, 12,513 routing entries, 3 public entities, 34-node "you" template in the real `demo` database (story checks pass: distance to Sergey = 4; routes 50 / 32 / 19%). Deployed; verified end to end on the emulators (Demo mode switch → map built from template with your last name → Reach Sergey Brin → route lights up, 73%). Portraits: skipped for now (cost gate; initials look real). `DEMO_DEFAULT_ON` flips at submission.

- [x] `packages/core/reach`: hop strength, pass-through, cost, **reverse hop-limited Bellman–Ford**, best-per-first-ask, overall %, bands. **Golden tests from doc 04 §3 first** (≈30 min)
- [x] `entities/` public-entity registry; nodes can carry `publicEntityId`
- [x] **`packages/seed`** (`07-demo-world.md`): pioneer-homage name generator (with blocklist) · hand-written story cast fixtures (rich profiles, life events) · "you" template (~35 nodes, family takes your last name, 4 pending requests) · ~1,000 background users (block model + rewiring, curated companies and cities, realistic masked contacts) · **writes only to `demo`** · **asserts distance(you, Sergey) = 4 and the route ranking** after seeding
- [ ] Portraits: dev-only page generates ~80 portraits with Gemini image generation (Firebase AI Logic) → `demo/avatars/` (one-off, ≈20 min, can run in the background)
- [x] **Demo mode toggle**: `setWorldV1` (claim + token refresh + store reload), `enterDemoV1` (profile mirror + template instantiation), **Settings → Reset demo**, `DEMO_DEFAULT_ON` for new accounts, the one disclosure line in Settings/About
- [ ] **Demo-world guards**: no outbound contact, masked contacts, non-clickable synthetic socials, grounded search only for public entities
- [x] Callable `reachV1`: auth, rate limit, world-bound graph load (cached), users-only intermediaries, public/user targets, masking (bands, rounded %, anonymized hidden intermediaries)
- [x] Reach UI: target search → route cards (P%, hop bands, weakest link, "via Linus") + overall reach + "searched N people in X ms"; **route lights up on the map**
- [x] **On-device "Draft my ask"** with `[ME] [ASK] [TARGET]` placeholders filled in locally

**Done when:** you flip Demo mode on, search Sergey Brin, see "via Linus → Grace → Dennis ≈ 50%" beat the 5-hop family route (≈ 32%) and the investor route (≈ 19%), and draft the ask to Linus on-device.

## G3 — Living map: News Pull + reminders (3.5h)

**Status (Nov 29):** built, verified on the emulators, deployed. News Pull runs in the browser once a day on open (and from **Pull now** on the News page): Tela life events from linked people, then grounded web news (demo world: public entities only; real world: News Pull on or closeness ≥ 8; max 3 searches a run), then a private review per item. Each item lands on its star (coral pulse until you open the star's News tab); only very big news reaches the Feed and the Inbox. Accepting a suggested dated trait closes the older fact of the same kind ("Lives in Seattle, WA until 11/20/2026" → "Lives in Austin, TX as of 11/20/2026"). Demo: 7 seeded life events (Ada engaged, Mary VP, Radia moved to Austin = big news; Frances' bakery, Linus, Peter, Edsger on their stars) and Katherine's evergreen birthday 7 days out. Gift ideas and "Draft congrats" are private AI tasks; on the emulators they fall back to a polite retry message (no AI backend there), so they get checked on the live site.

- [x] News Pull runner: life events → **grounded cloud search (T0)** → **private review (T1)**: importance, `major`, why it matters, action, dated trait suggestion → dedupe (deterministic ids) → `users/{uid}/news` → pulse on the node. Cap 3 web searches per run (free-tier friendly)
- [x] On app open (if > 20h since last) and a **"Pull now"** button with progress. Grounding sources render as links; Google's **search suggestions** render as Google sends them, in a sandboxed frame
- [x] **News on the node**: pulse + News tab (opens first when unread, marks read), BIG NEWS tag, "Draft congrats" (private), and the **suggested dated trait** with Add / Edit / Dismiss (MM/DD/YYYY). Accepting supersedes the older fact of the same kind. Only `major` items reach the notification center
- [x] Scheduled **`dailyReminders`** (daily 08:00 America/Los_Angeles): birthdays at **10/7/5/3 days** for closeness ≥ 7 → notifications, idempotent ids, both worlds. Entering or resetting Demo mode writes today's reminders at once. *Mother's/Father's Day and partner anniversary: later (no data field yet; not in season for judging)*
- [x] Reminder card → **gift ideas from private traits and notes** (Feed, News page, and on the person's star)
- [x] Notification center: the **Inbox** lists big news and reminders (connection requests join in G4). Reset demo now also clears news, notifications and the last-pull time, so the story replays

## G4 — Network: matching, faint links, backfill, expand (4h)

**Status (Nov 29):** built and verified on the emulators (deploy pending a Firebase CLI re-login). Notes from review folded in: the **Inbox is for connection requests only** (big news and birthdays live in the Feed and News), **Invite to Tela** on every star that isn't on Tela, and **your own news and traits** on Me.

- [x] **Findability toggles** on Me (emails, phones, socials, birthday; name always counts). *Email verification link for typed emails: later*
- [x] `packages/core/facts` (normalize email with Gmail rules, phone E.164, socials, names, DOB; `matchVerdict`) + tests
- [x] HMAC blind index: `idx/` (findable profile facts) and `shadowIdx/` (facts on people's maps). Per-world pepper in a server-only document (`_server/pepper`, rules deny all); Secret Manager later changes one file
- [x] Matching on node writes (real world): ≥ 4 facts, or 3 + 2 mutual; a different DOB vetoes → node "suggested" → **"Bob is on Tela. Connect"** on the card
- [x] `connectV1` re-checks the match, sends the request, draws a faint link (synthetic demo people accept at once) → **Inbox** accept/decline via `respondV1` → confirmed both ways, then **"Add Jean to your map"** opens pre-filled (name, role, how they know you, linked). Declining is silent
- [x] **Sign-up backfill** on the first `onboarded` write; demo entry seeds "Jean Postel and 3 others already have you on their map"; Reset demo clears requests and links
- [ ] Search-to-add requiring ≥ 4 correct facts (later)
- [x] `expandV1`: a confirmed Tela user up to 2 links away → their confirmed connections (public card + link band only), fanned out around their star, earlier steps dimmed, breadcrumb "You › Jean › Dennis". Layer 3 is the limit
- [x] **Invite to Tela** for stars not on Tela: email (subject + message), SMS and WhatsApp prefilled; socials copy the message and open their profile or DM page (copy only in the demo world: never a real stranger's page). Resend email later
- [x] **Your news** on Me (≤ 100 characters, live 14 days): shared with your confirmed connections through `lifeEvents` (`audience`), picked up by their News Pull; people it names join your map ("Just got engaged to Mat" → Mat, partner, with Undo); when it wraps up, **keep it as a trait** (dated) or let it go. **Your traits** on Me, same one-liners as on a star. Traits everywhere are capped at 100 characters (older, longer ones are trimmed on read)

### G4 round 2 (Nov 29, review notes)

- [x] **Inbox → map:** open a request to see the best chain from you to them lit on your sky, their public card, then accept or decline there (`profileV1`)
- [x] **Declines:** you stay on their map; their closeness for you is capped at 7, then 5, then 3 per declined request. They can ask again after 14 days while the cap is ≥ 5; below that only you can reconnect (Inbox → Declined → Connect). Connecting lifts every cap. Rules keep `cap` server-only
- [x] **Map:** one click opens a card, double click opens their connections, double click on empty sky or Esc leaves; **search your map** lights your path to them (you → place → them) and opens their card
- [x] **Feed timeline:** birthdays, then all news newest first (big news flagged), each with its dated-trait suggestion. Your connections' **own traits and news** show on their star (News and Traits tabs) with one-click **Add** to your side; your own traits are labelled "your connections see these". News Pull also runs a light pass (posts and milestones only) on every open
- [x] **Find on Tela** (search-to-add): ≥ 4 correct facts, reveals name and role only; adding sends the request. Demo: Steve Sutskever (steve@juniperatlas.example, +1 510 555 0142, born 06/21/1987)
- [x] **Your Tela code (QR)** on Me: scanning connects you at once on both maps; share or copy the link; New code retires the old one (`qr/` server-only)
- [x] **Email sign-in links** (passwordless, enabled on tela-be8bc): guests add an email on Me and keep their account; "Email me a sign-in link" on the sign-in page

## G5 — Extras (3h)

**Status (Nov 29):** smart add, LinkedIn import and crush built, tested on the emulators and deployed. Web push is built and switches on once the web-push key (VAPID) is added. Before G5, a polish round: top-bar search, Find on Tela on the forms with auto-find, a Spread control, holiday reminders, stronger "on Tela, not connected" nudges, a prominent Tela code.

- [x] **LinkedIn CSV import** (Me): Connections.csv read in the browser → people already on your map get their LinkedIn and email; the rest are hidden 0.5 stars under the LinkedIn anchor, whose card shows the count, opens LinkedIn, and brings anyone onto the sky
- [x] **Crush** (`crushV1`): server-only `crushes/`, mutual → both notified (heart card in the Feed), confirmed partner both ways → "unavailable", otherwise silent; 3 active, one change a day. Demo: Brendan Hinton has a crush on you
- [x] **Smart add** (private AI, on-device first): a sentence → the add form filled in (name, role, relation, closeness, place, contacts, birthday, traits); names, places, contacts and dates masked before any cloud fallback; a plain parser when no AI is available
- [x] **FCM web push** for reminders, very big news, a mutual crush and connection requests (Firestore triggers → `sendPush`; a minimal `push-sw.js`; "Notifications on this device" on Me). *Needs `VITE_FCM_VAPID_KEY` from Firebase console → Cloud Messaging → Web Push certificates*
- [x] **Round 4 (Nov 29):** partner heart needs both sides (server-only `bond`); very big news gets next steps ("Draft a congratulations note", "Engagement gift ideas") drafted privately from your notes plus what they share with you on Tela; non-Tela contacts drawn as bright orbs with initials and a one-tap contact bar (call, text, WhatsApp, email, socials) on every card; double-click a sector or a place to spotlight it and everything tied to it; daily Reach ideas under "TELA · MY MAP"; a "lit" count next to Dim below; Kevin Bacon six strong intros away in the demo
- [ ] Polish: empty states, loading skeletons, mobile width, contrast check

---

## S — Submission block (3h, starts by Nov 30 10:00 AM PT, no exceptions)

1. **Final deploy + judge-path check** (30 min): clean Chrome profile → open the URL → sign in (lands in Demo mode) → onboarding gate (4 fields, under a minute) → Reach Sergey Brin → News → Reminders → toggle Demo mode off and on. Repeat with the on-device flag enabled. Fix only blockers.
2. **README** (30 min): what it is · **how hybrid inference is used** (tier table + router diagram) · **judge setup** (Chrome 139+, enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, restart, click "Enable private on-device AI", or just use cloud fallback) · demo-world note · architecture · the Reach algorithm in 10 lines · local run · license.
3. **Video ≤ 3:00** (75 min). Stitch the clips from each gate. Script:
   - 0:00 **Hook**: "Could you get an intro to Sergey Brin? He's four people away from you, and the best path isn't the obvious one."
   - 0:15 Sign up → findability toggles → enable on-device AI (download bar) → "4 people already have you on their map"
   - 0:35 Add a person with traits → ⚡ on-device value suggestion and trait structuring
   - 0:55 The constellation map: rings = value, lit vs faint, expand Linus's network
   - 1:15 **Reach Sergey Brin**: via Linus → Grace → Dennis ≈ 50% beats the 5-hop family route (≈ 32%) and the investor route (≈ 19%), while the LinkedIn shortcut is ≈ 0.5%. The route lights up: "searched 1,000 people in 40 ms"
   - 1:45 **DevTools → Offline**: "Draft my ask" to Linus still works on-device
   - 2:05 **News Pull**: ☁ grounded real news on Sergey/Google → ⚡ private relevance ("Frances opened her bakery, and she loves frosting") → ⚡ the news badge on Frances's node offers the trait "Frances owns a bakery as of …", accepted in one tap
   - 2:25 Katherine's birthday in 7 days → on-device gift ideas from traits
   - 2:40 **AI Activity panel**: what ran where and what was redacted. Close on the privacy promise.
4. **Devpost write-up** (30 min): Inspiration · What it does · **How we built it (hybrid inference)** · The algorithm · Challenges · Accomplishments · What's next (Spanner Graph, life events, Android, open social APIs) · Built with. Screenshots + repo link. **Submit before 1:00 PM PT**, then use the final hour only to edit text.

## T — Teardown (after judging ends and winners are announced, ≈ Dec 21)

`npm run demo:teardown` → deletes the `demo` database, resets every account's `world` claim to `real` (real accounts are kept), deletes guest accounts and demo assets, turns off `DEMO_WORLD` and `DEMO_DEFAULT_ON`, sets `VITE_AI_INSIGHTS_DEFAULT=false` (AI view off by default), redeploys, and verifies nothing demo remains. Details in `07-demo-world.md` §6. **Don't run it before judging ends** (Dec 9–16), because judges use the demo.

---

## If you're more than one person

| Track | Owns | Gates |
|---|---|---|
| A: Frontend & map | design step, shell, forms, `GraphView`, Reach/News/Inbox UI | D, G1–G4 UI |
| B: Backend & algorithm | rules, worlds, triggers/projections, `reach`, matching/HMAC, seed, scheduler | G0 core, G2 core, G4 core |
| C: AI & story | router, pseudonymizer, all AI tasks, AI Activity panel, README, video | G0 router, G1/G3 AI, S |

Interfaces to agree on first (30 min): `packages/core` types + zod schemas (Node, Edge, Entity, ReachResult, NewsItem), callable signatures, and seed IDs.

## Risks & mitigations

| Risk | Mitigation |
|---|---|
| Judges don't enable the Chrome flag | Everything works via pseudonymized cloud fallback. The badge and README explain it, and the video shows on-device clearly (offline demo). |
| On-device model download is slow during recording | Pre-download on the recording machine (`await LanguageModel.create()`) the day before |
| Gemini free-tier rate limits during News Pull | Cap 10 nodes/run, back off, cache results, seed a few pre-pulled news items |
| Grounded JSON comes back malformed | Ask for JSON in text, parse leniently, retry once, else show plain summary + sources |
| App Check blocks anonymous judges | Test the production URL in a clean profile at every gate. Keep reCAPTCHA Enterprise configured for the Hosting domain |
| Cold starts make Reach feel slow | `minInstances: 1` on `reachV1` during judging week, plus a skeleton UI |
| Seeded background accidentally beats the story route or puts Sergey within 3 hops | Seed asserts distance = 4 and the ranking, and fails loudly; tune and reseed (deterministic) |
| Realistic synthetic contacts belong to real strangers | Separate DB and pepper (no matching), masked display, hard no-outbound guard, non-clickable links, no grounded search on synthetic people |
| Demo mode toggle leaves stale data on screen | One `world.ts` switch point: refresh token → new Firestore instance → clear stores → reload. Tested both directions at every gate |
| Rules restrict using a real person (Sergey Brin) | `DEMO_TARGET=fictional` and reseed (≈ 5 min) |
| Design step eats build time | Hard 1h timebox; the prototype is reused as the real `GraphView` |
| Scope creep | Gates are strict. Nothing from a later gate starts until the current gate is deployed and its clip is recorded |
| Official rules differ from the mirrors | Paste the rules into `docs/rules.md` before G1 ends |

## First commands (G0)

```powershell
npm install -g firebase-tools
```
```powershell
firebase login
```
```powershell
npm create vite@latest apps/web -- --template react-ts
```
```powershell
firebase init hosting functions firestore emulators
```
```powershell
firebase firestore:databases:create demo --location=nam5  # use the same location as (default)
```
