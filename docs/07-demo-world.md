# 07 — Demo mode: a realistic world in a separate database you can delete

**Goal:** flip **Demo mode** on and your account joins a rich, realistic network: real-looking people with full profiles, photos, life events and history. Then use **Reach** to find the best route to **Sergey Brin**, who sits **at least 4 degrees** from you. Flip it off and you're back in the real network.

The demo world lives in its own database. After the hackathon, one command removes it, and real Tela only ever contains real users.

**Presentation rules (decided):**
- **No** demo banners, badges or "fictional" labels anywhere in the flow.
- **No** obviously fake contacts (`example.com`, `555` numbers, `demo_` handles).
- The **only** disclosure is **one line you place in the app** (suggested spot: Settings next to the Demo mode toggle, and the About page), plus the README and Devpost text.
- Suggested wording: *"Demo mode uses a synthetic network. People, contact details and relationships are fictional; public figures appear with public information only."*

---

## 1. How Demo mode works

```
Firebase project "tela"
├── Firestore (default)   ← real users and real maps only, never seeded
├── Firestore demo        ← the synthetic world + each account's demo copy of "you"
├── Auth                  ← one set of accounts; token claim world = "real" | "demo"
├── Functions             ← one codebase. Demo triggers exported only while DEMO_WORLD=on
└── Storage               ← demo assets (generated portraits) under demo/ only
```

**The toggle** (Settings → Demo mode, plus a quiet switch in the profile menu):
1. `setWorldV1("demo")` sets the custom claim `world: "demo"`, and the client refreshes its ID token.
2. `data/world.ts` re-resolves the database (`getFirestore(app, "demo")`), clears in-memory stores and reloads. It takes about a second.
3. **First entry** runs `enterDemoV1`, which builds *your* place in the demo world from a **"you" template**:
   - shows the onboarding gate for the demo world, **pre-filled** from your real profile (name, DOB, email, interesting fact) for you to confirm. Only those fields and your photo are copied; your real map never is
   - creates your demo map: about 35 people and places (family, friends, coworkers, the hackathon where you met Linus, your company, conferences) with values, traits and descriptions
   - family members take **your real last name** ("Hedy ⟨YourLastName⟩"), so it reads as your map
   - links you into the network as the template identity (`templateOf: "you"`), so every fake user who "knows you" knows *you*
   - puts **4 pending connection requests** in your inbox ("Jean Postel and 3 others already have you on their map"). This makes entering Demo mode feel exactly like signing up for real, and it exercises the backfill flow.
4. Toggle off: `setWorldV1("real")`, and the same reload. The real `(default)` database was never touched.
5. **Settings → "Reset demo"** rebuilds your demo copy from the template (a settings item, not a banner).

| Isolation concern | Guarantee |
|---|---|
| Which database a request uses | Only from the verified `world` claim, resolved in one place on the client (`data/world.ts`) and one on the server (`dbFor(request)`) |
| Security rules | `(default)` rejects tokens with `world == "demo"`. `demo` requires them. Separate rules files |
| Triggers | Bound per database (`onDocumentWritten({ …, database: "demo" })`), exported only while `DEMO_WORLD=on` |
| Matching | Separate HMAC pepper (`HMAC_PEPPER_DEMO`), so demo contacts can **never** match real users |
| **Outbound contact** | **Hard guard in demo world:** no email, SMS, invite or push goes to a node's contact details. `mailto:`/`tel:` and social profile links render as text, not links, for synthetic people. Push notifications go only to *your own* device |
| Contact display | Contact details are **masked by default** (`g•••••@gmail.com`, `+1 (415) •••-••47`, tap to reveal). This is good privacy UX for real Tela anyway, and it keeps realistic-looking contacts out of screenshots and the video |
| News about synthetic people | Grounded web search **never runs on synthetic people** (a realistic name could return a real stranger's news). Their updates come from seeded **Tela life events**. Grounded search runs only for **real public entities** (Sergey Brin, Google, Stanford, NeurIPS…) |
| Seeding safety | The seed refuses any target database other than `demo` |
| Judges | New accounts **start in Demo mode while `DEMO_DEFAULT_ON` is set** (judging window), so judges land in a rich world. They can flip it off like anyone else. Sign-in: Google or "Continue as guest" (anonymous) |

**Alternative considered:** a separate Firebase project. It gives total isolation, but means a second URL and duplicate setup, and the "same account, flip a switch" experience you asked for isn't possible. Rejected.

---

## 2. The Sergey Brin story (≥ 4 degrees)

Sergey Brin is a **public entity** (§5), not a Tela user, so only ratings *into* him exist. **No path shorter than 4 hops exists.** The seed asserts that.

| # | Route from you | Hops | Planted ratings (asker→receiver / receiver→asker) | P(success) |
|---|---|---|---|---|
| **1** | **Linus Engelbart** (your great friend, met at a hackathon) → **Grace Lamport** (his close friend; early Google engineer and angel investor) → **Dennis Shannon** (her tech lead at early Google, one of Sergey's oldest friends) → Sergey | **4** | 9/9 · 8.5/8 · 9/8.5 · 9 | **50%** ✅ |
| 2 | Mom (Hedy) → **Margaret Cerf** (her college roommate) → **Alan Kleinrock** (Margaret's son, Google engineer) → **Barbara Thompson** (his director) → Sergey | 5 | 10/10 · 7/7 · 9/9 · 8/7 · 8 | 32% (a longer family chain still beats weaker short ones) |
| 3 | **Radia Knuth** (your coworker) → **Whitfield Allen** (her VC partner) → **Judea Minsky** (Stanford professor) → Sergey | 4 | 7/6 · 8/7 · 7/7 · 6 | 19% |
| 4 | **Shafi Conway** (met once at NeurIPS) → Grace → Dennis → Sergey | 4 | 3/2 · 8/7 · 9/8.5 · 9 | 4% (a weak first hop kills an otherwise great route) |
| 5 | **Ilya Hassabis** (LinkedIn connection, Google PM) → **Tim Pearl** → Barbara → Sergey | 4 | 0.5 · 7/7 · 7/6 · 8 | 0.5% (the LinkedIn trap) |

Overall reach ≈ **73%** (top 3 combined). Numbers come from [`reach-calibration.mjs`](reach-calibration.mjs).

**What the demo shows:**
- The best route goes through a *friend*, not the most "Google-adjacent" contact.
- A 5-hop family chain beats a 4-hop professional one.
- One weak hop (NeurIPS, LinkedIn) ruins a route.
- "Draft my ask" writes the message to **Linus**, on-device.

**The seed checks its own story:**
- BFS distance(you → Sergey) is **exactly 4**: no 1-, 2- or 3-hop path exists. The generator keeps every Sergey-adjacent background user out of your 2-hop neighborhood.
- Reach returns routes 1–3 in this order, with route 1 ≥ 45%.

The story is data (`packages/seed/story.ts`). Changing who's in the chain, or letting Grace know Sergey directly (which makes him 3 degrees away), is a one-line edit and a reseed.

**Built (Nov 29), `packages/seed`:** `buildWorld(20261130)` → **1,000** synthetic users (31 hand-written cast + 969 generated), **12,513** routing entries (`adj`, keyed `u:<uid>` / `e:<entityId>` like the trigger), 3 public entities (Sergey Brin, Google, Stanford: public facts only), and the "you" template (**34** nodes, `inRatings`, 4 `pendingRequests`). Checked on every build: distance(you, Sergey) = **4**, Reach (core `findRoutes`) = Linus **50%**, Mom **32.2%**, Radia **19.1%** (next: Frances 14.9%), overall **72.6%**, names unique and never a real pioneer or blocked surname, all ratings on the 0.5 grid, every template node a valid `MapNode`.
- **Added Nov 29, after generation** (so nothing above moves): **Kevin Bacon** (public entity, a nod to "six degrees of Kevin Bacon") exactly **6 strong, warm intros** away: you → Frances → Rosa Escoffier (film-set caterer, her pastry-school friend) → Orson Varda (location manager) → Agnes Kubrick (casting director) → Sidney Truffaut (producer) → Kevin Bacon, ≈ 30%, every hop "strong" (checked on every build). Also **the President of France** (the office, public facts only) through Radia → Whitfield, and **Irene Rumelhart**, VP of Research at Riverbend AI, through your sister Ada. Each chain hangs off one person you know and leads nowhere else, so it can't shortcut any other route. Now 1,005 users and 5 entities (Google and Stanford marked as organizations, which aren't offered as Reach ideas).
- To keep that ranking stable, the generator prunes background ties. Sergey's raters and the deeper story people (Grace, Dennis, Margaret, Alan, Barbara, Whitfield, Judea, Tim, 6 background Googlers) keep non-story ties only to people ≥ 3 hops from you. The story first hops (Linus, Mom, Radia, Shafi, Ilya) get no non-story ties to your other contacts. For the same reason, Mom and Dad aren't linked to each other inside the synthetic graph (they still are on your map).
- Family template nodes use `lastName: "{{you.lastName}}"` (and the synthetic family users likewise); `enterDemoV1` / Reach substitute the judge's last name.
- Contacts in the template use the reserved `.example` email TLD and the fictional 555-01xx phone range: never deliverable, and masked in the UI anyway. (This trades a little realism against the "no obviously fake contacts" rule for zero risk of matching a real stranger.)
- `npm run build --workspace packages/seed` rebuilds `fixtures/demo-world.json` (deterministic). `node scripts/demo-check.mjs` checks the fixture. `node scripts/demo-seed.mjs [--wipe]` writes it to the emulator; `node scripts/demo-seed.mjs --project tela-be8bc --database demo --wipe` writes the real demo database (refuses any other database).

---

## 3. Names: homage to computer science, AI and internet pioneers

Every synthetic user gets a **mixed** name: one pioneer's first name with another pioneer's last name (Grace Hopper + Leslie Lamport → **Grace Lamport**).

**Story cast** (hand-written, rich profiles):

| Person | Homage | Role in the story |
|---|---|---|
| Linus Engelbart | Torvalds · Engelbart | Your great friend from a hackathon; indie founder, full-stack engineer |
| Grace Lamport | Hopper · Lamport | Early Google engineer, now an angel investor; Linus's close friend |
| Dennis Shannon | Ritchie · Shannon | Grace's tech lead at early Google; one of Sergey's oldest friends |
| Hedy ⟨you⟩ | Lamarr | Your mom |
| Vint ⟨you⟩ · Ada ⟨you⟩ | Cerf · Lovelace | Your dad · your sister |
| Margaret Cerf | Hamilton · Cerf | Mom's college roommate |
| Alan Kleinrock | Turing/Kay · Kleinrock | Margaret's son, Google engineer |
| Barbara Thompson | Liskov · Thompson | Alan's director at Google |
| Radia Knuth | Perlman · Knuth | Your coworker |
| Whitfield Allen | Diffie · Frances Allen | Radia's VC partner |
| Judea Minsky | Pearl · Minsky | Stanford professor |
| Shafi Conway | Goldwasser · Lynn Conway | Met once at NeurIPS |
| Ilya Hassabis · Tim Pearl | Sutskever · Hassabis · Berners-Lee · Pearl | The LinkedIn trap |
| Frances Kernighan | Allen · Kernighan | Loves frosting; just opened a bakery (News + gift ideas) |
| Katherine Wirth | Johnson · Wirth | Loves blue hydrangeas; birthday in 7 days (reminder) |
| Edsger Liskov | Dijkstra · Liskov | Hates spiders (trait structuring) |
| Jean Postel · Ivan Goldberg · Lynn Backus · Karen Metcalfe | Sammet · Postel · Sutherland · Adele Goldberg · Conway · Backus · Spärck Jones · Metcalfe | Already have you on their map (backfill inbox) |

**Generator rules for the background population:**
- Pool: about 70 pioneers. Combine first names and last names from *different* pioneers.
- **Never** output a pioneer's real full name. Block a list of real notable people, plus all Google founder and executive surnames (Page, Brin, Pichai, Schmidt, Wojcicki, Mayer), so nothing gets confused with the real Sergey storyline.
- Unique names only. Spread first-name usage evenly.

---

## 4. Making it realistic and rich

| Aspect | Approach |
|---|---|
| **Profiles** | Story cast hand-written: city, current role and company, past roles, education, 2–3 sentence bio, interests, 2–3 socials, DOB, findability settings. Background profiles assembled from **curated** lists (real cities; realistic job titles; ~80 plausible startup names written by hand, not faker's "Schaden-Kuhn LLC"; plus real large employers and universities as public places) |
| **Photos** | About 80 **photorealistic portraits generated with Gemini image generation through Firebase AI Logic** (cloud), created once from a dev-only page, stored at `demo/avatars/`. Prompts describe generic diverse people and **never use pioneer names**, so nobody's likeness is copied. Background users without portraits use initials, which is how real apps look. **Cost gate (your request): before generating anything, check the current per-image price and free-tier eligibility, pick the cheapest model that looks good, cap the count, test a handful first, and discuss with you before running the full batch.** Rough guide only: at 2025 list prices, image models were about $0.02–0.04 per image, i.e. a few dollars for 80. Images are generated once and stored, never regenerated per visit |
| **Contacts** | Realistic formats: personal emails on mainstream providers, work emails on the fictional company domains, valid-format phone numbers, plausible social handles. **Masked by default**, never contacted, never linked (§1) |
| **History** | Each cast member has **3–6 Tela life events** over the past two years (new job, moved city, launched a product, got engaged, ran a marathon), feeding News Pull. No fabricated press articles attributed to real outlets |
| **Your demo map** | About 35 nodes with written traits and descriptions ("Linus: we've shipped 4 hackathon projects together; he hates long meetings; send him obscure sci-fi"), values, places (the hackathon, your company, NeurIPS 2025, Google I/O, the family reunion), and a LinkedIn branch of about 300 contacts at 0.5 |
| **Topology** | About 1,000 synthetic users and 25k nodes: a stochastic block model over around 60 communities (families, companies, schools, clubs, conferences) plus Watts–Strogatz rewiring for small-world shortcuts. Ratings follow the connection-type prior ± noise (σ ≈ 1.2), with 30% asymmetric pairs and 10% faint links. A handful of background "Googlers" rate Sergey 4–6, outside your 3-hop radius |
| **Determinism** | Fixed random seed and committed fixtures (`packages/seed/fixtures/*.json`), so every reseed produces the same world and the video is reproducible. No AI calls at seed time (the portraits are generated once and stored) |

---

## 5. Public figures are first-class "public entities"

`entities/{id}` holds real public people and orgs: name, role, public links, and later a Wikidata / Knowledge Graph ID. Many maps point to the same entity, which is how a dozen synthetic users can all "know" the same Sergey Brin without fuzzy matching. It's also how real Tela will handle any public figure.

**Guardrails for Sergey Brin (and any real public figure), enforced in the seed and UI:**
- Only **public facts**: name, public role, public org links. **No** DOB, contacts, invented traits, quotes or private details about him.
- He is never a first hop. "Draft my ask" only addresses your own contacts.
- News Pull on him returns **real public news** via Google Search grounding.

---

## 6. Teardown after judging (≈10 minutes, one script)

**Don't run this before judging ends (Dec 9–16).** `npm run demo:teardown` does, in order:
1. `firebase firestore:databases:delete demo`
2. Sets the `world` claim back to `"real"` on **every** account (real accounts are kept), and deletes the anonymous guest accounts created during judging
3. Deletes the `demo/` Storage prefix and the `HMAC_PEPPER_DEMO` secret
4. Sets `DEMO_WORLD=off` and `DEMO_DEFAULT_ON=off`. The Demo mode toggle, demo triggers and the disclosure line disappear on the next deploy.

It also sets `VITE_AI_INSIGHTS_DEFAULT=false` in `apps/web/.env.production`, so after judging the AI view ("Show how Tela's AI works") is off unless a user turns it on.

A post-teardown check asserts that the `demo` database is gone and no token carries `world: "demo"`. The real `(default)` database is never touched.
