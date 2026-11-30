# 03 — Architecture: how every piece works

## 0. Decisions log

| Decision | Choice | Why |
|---|---|---|
| Platform | **Web (Chrome), React + Vite + TypeScript** | Strongest on-device path (9k tokens, JSON output), judges open a URL, eligible for Best Web/Chrome |
| Values visibility | **Private to the rater; others see bands only** | Honest ratings; still usable by routing |
| Expanding someone's map | **Only confirmed Tela users who are visible in network** | Non-users never consented to being shown |
| Build scope | **Plan everything; ship gates with clean cut-offs** | See `05-dev-plan.md` |
| AI | **All inference through Firebase AI Logic** (hackathon rule) | No Genkit / server Gemini SDK; Functions do only non-AI work |
| News Pull timing | Catch-up on app open (> 20h since last) + "Pull now"; scheduled Function for reminders/push | AI must run in the client SDK |
| Data store | **Firestore** + server-only collections for routing and matching | Fastest to build, realtime, offline cache; Spanner Graph later |
| Demo data | **Demo mode toggle** → a separate, deletable Firestore database `demo` with a realistic synthetic network (pioneer-homage names). Reach target: **Sergey Brin**, a public entity ≥ 4 degrees away | Real `(default)` DB stays clean. See `07-demo-world.md` |
| Frontend design | **Research + design proposal, approved before any UI is built** | Inspiration and brief in `06-design-direction.md` |
| Code structure | **Pure domain core + ports/adapters + derived projections** (§12) | Quick to build now, swappable for scale later |

## 1. Stack

| Layer | Choice |
|---|---|
| Frontend | React 19, Vite, TypeScript, Tailwind v4 + shadcn/ui, React Router, Zustand (graph state) |
| Map | `react-force-graph-2d` (d3-force on canvas) with custom node painting and a **radial force by value** (stronger = closer to you) |
| Firebase client | Auth (Google + anonymous for judges), Firestore (offline persistence on), Functions (callables), Messaging (web push), **AI Logic (`firebase/ai`)**, App Check (reCAPTCHA Enterprise) |
| Backend | Cloud Functions 2nd gen, Node 22, TypeScript, bundled with esbuild. Secret Manager for the HMAC pepper |
| Utilities | `libphonenumber-js` (E.164), `papaparse` (LinkedIn CSV), `date-fns`, Vitest |
| Hosting | Firebase Hosting (SPA). Blaze plan (needed for Functions and Secrets) |

```
tela/                              npm workspaces
  apps/web/                        React app
    src/data/world.ts              the ONLY place that picks the (default) or demo database
    src/data/repos/                typed repositories; features never call Firestore directly
    src/ai/                        privacy router, tasks, pseudonymizer, inference badge
    src/graph/                     GraphView interface + renderer adapter, layout, styling
    src/features/                  onboarding, nodes, reach, news, reminders, inbox, linkedin, crush, demo
  functions/src/
    api/                           callables (thin: auth → App Check → rate limit → zod validate → service)
    triggers/                      projections: adj, idx, shadowIdx (idempotent, rebuildable)
    jobs/                          schedulers (reminders)
    adapters/firestore/            GraphStore, IdentityIndex, EntityStore implementations
  packages/core/                   PURE TS, no Firebase: types + zod schemas, normalization,
                                   match scoring, reach algorithm, bands, value priors
  packages/seed/                   demo world generator + story assertions
  scripts/                         demo:seed · demo:reset · demo:teardown · rebuild-projections
  firestore.rules  firestore.demo.rules  firebase.json  LICENSE (Apache-2.0)  NOTICE
```

## 2. Data model (Firestore)

```
users/{uid}                         owner rw · public subset via callable only
  firstName, lastName?, name (display "first last"), dob, email, emailVerified
  emails[] (extra), phones[], socials[{platform, handle}], city, work{company, title}, school, bio, interests[]
  fact: { text, sentiment, object, category, visible: true }   ← the one interesting fact (profile gate)
  onboarded: bool   ← rules allow true only when name, dob, ≥1 email and fact are valid
  findable: { email0: true, phone0: false, instagram: true, dob: false, ... }
  settings: { appearInReach: true, reminderMinValue: 7, locale: "en-US", tz }
  lastNewsPullAt

users/{uid}/nodes/{nodeId}          owner rw ONLY
  kind: person|place, name (display), type (+subtype), value (0.5–10), newsPull: bool
  person: firstName, lastName? (optional, but search and matching lean on it), role? ("Partner at a16z"). Read via parseMapNode(), which upgrades older name-only docs
  gravity? (0.5–10, optional), gravityReason?   ← how much pull they have; PRIVATE like value (closeness). adj entries carry it as g
  contacts[], socials[], dob?, website?          ← "facts" used for matching
  description, traits[{text, sentiment, object, category, asOf?, until?, source?}]   ← PRIVATE, never leaves owner
                    (asOf/until: dated facts such as "lives in Florida"; source: manual | news URL | life event)
  newsUnread: int   (badge on the node; cleared when its News tab is opened)
  placeId?          (person attached through a place)
  linkedUid?, linkStatus: none|suggested|faint|confirmed
  publicEntityId?   (this node is a known public figure or org, see entities/)
  hidden: bool      (LinkedIn imports)
  source: manual|linkedin|backfill

edges/{minUid_maxUid}               readable by the two participants
  a, b, status: faint|confirmed, requestedBy, createdAt      ← no values here

connectionRequests/{id}             readable by from/to
  from, to, fromNodeId, connectionType, status: pending|accepted|declined

users/{uid}/news/{id}               owner rw: headline, url, date, category, importance, major, why, action, nodeId, source,
                                    suggestedTrait?{text, sentiment, object, category, asOf}, suggestion: pending|accepted|dismissed
users/{uid}/notifications/{id}      owner r: kind (reminder|news|request|crush), payload, readAt

entities/{id}                       signed-in read · admin/seed write
  public figures and orgs: name, role, publicLinks[], kgId? (Wikidata / Knowledge Graph, later)
  many maps can point at the same entity, so Reach can target public people who aren't Tela users

── server-only (rules: deny all; Admin SDK) ──
adj/{uid}            { out: { [entityId]: { r, type, faint } } }   routing graph, trigger-maintained
idx/{hmac}           { uids: [] }                      findable profile facts
shadowIdx/{hmac}     { refs: [{ownerUid, nodeId}] }    facts in people's maps (for backfill + non-user targets)
crushes/{fromUid}    { to: [uid] }
fcmTokens/{uid}
```

**Rules principle:** a user can read and write only `users/{self}/**`, their `edges`, and their `connectionRequests`. Everything about other people comes through callables that enforce visibility.

**Lighting up (packages/core `completeness.ts`):** `profileCompleteness` and `nodeCompleteness` score 0–100 with weights that favour what makes Tela work (contact details and names for matching; work, school and city for Reach), and name the single most useful missing field with a one-line reason. Shown as the gold arc around your star, the Feed nudges, the Me checklist and each card's "Charted" bar. **Soft unlocks:** `reachUnlock` opens Reach at a 60% profile and 5 people; always open in the demo world so judges are never blocked. G2's `reach` callable re-checks it server-side.

**Profile gate (enforced twice):**
- **Client:** the shell routes every signed-in session to `/onboarding` until `users/{uid}.onboarded` is true.
- **Server:**
  - Rules validate the profile write: `onboarded == true` is accepted only with a non-empty name, a `YYYY-MM-DD` DOB, at least one email, and a fact of 3–200 characters.
  - Writes under `users/{uid}/nodes` require `get(users/{uid}).data.onboarded == true`, at the cost of one extra read per node write.
  - Callables that touch the network (`reach`, `searchToAdd`, `expandProfile`, crush) re-check the profile and refuse with `failed-precondition` when it's incomplete.
- `completeOnboarding` runs once on the first `onboarded` write. It does the sign-up backfill (§4).
- Each world has its own profile. The first entry into Demo mode shows the same onboarding form, pre-filled from your real profile, so the gate behaves the same in both worlds.

## 3. The hybrid AI layer: the "privacy router" (judging criterion 1)

Every AI call is a **task** with a declared **data tier**. The router decides where it runs.

**AI is invisible to users.** Suggestions simply appear, failures fall back silently (the type prior stands, a trait stays plain text), and the on-device model downloads quietly after the user's first click (`autoEnableDeviceModel`). Nothing in the normal UI mentions on-device vs cloud.

**The AI view (for judges and the video):** Me → "Show how Tela's AI works" reveals a live badge (on-device / cloud · redacted / cloud · search) from `response.inferenceSource`, the on-device model card, and the **AI Activity** log (task, tier, where it ran, what was redacted; no content stored). Its default comes from the build flag `VITE_AI_INSIGHTS_DEFAULT` (`apps/web/.env.production`): **true during judging**, false afterwards. A user's own choice is stored on their device and wins.

| Tier | Data | Allowed where |
|---|---|---|
| **T0 Public** | org names, public figures, websites, public web news | Cloud (Google Search grounding needs `ONLY_IN_CLOUD`), or on-device |
| **T1 Private** | traits, descriptions, connection types, names of your people, DOBs | **On-device first.** Cloud only after **pseudonymization** (names → `[P1]`, contacts/DOB stripped) with re-hydration locally |
| **T2 Secret** | values, crushes | **Never sent to any model.** Deterministic code only |

Two Firebase AI Logic patterns, both used on purpose:
1. **SDK-managed hybrid**: `InferenceMode.PREFER_ON_DEVICE` for T0 tasks such as summarizing public news. On-device saves cost and latency, and the SDK falls back to the cloud automatically.
2. **Custom routing** for T1: check `LanguageModel.availability()`. If the on-device model is available, use an `ONLY_ON_DEVICE` model with the raw prompt. Otherwise use an `ONLY_IN_CLOUD` model with a **pseudonymized** prompt. (We can't use `PREFER_ON_DEVICE` here, because its automatic fallback would send the raw private prompt to the cloud.)

```ts
// web/src/ai/router.ts (sketch)
const ai = getAI(app, { backend: new GoogleAIBackend() });
const device = getGenerativeModel(ai, { mode: InferenceMode.ONLY_ON_DEVICE, onDeviceParams: {...} });
const cloud  = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD, inCloudParams: { model: CLOUD_MODEL } });
const hybrid = getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE });
const grounded = getGenerativeModel(ai, { mode: InferenceMode.ONLY_IN_CLOUD,
                   inCloudParams: { model: CLOUD_MODEL, tools: [{ googleSearch: {} }] } });

export async function runTask<T>(task: Task<T>, input: TaskInput): Promise<Result<T>> {
  if (task.tier === "T2") throw new Error("T2 data never goes to a model");
  if (task.tier === "T0") return exec(task.grounded ? grounded : hybrid, task.prompt(input));
  if (await deviceReady()) return exec(device, task.prompt(input));
  const { text, restore } = pseudonymize(task.prompt(input), input.entities);
  return restore(await exec(cloud, text));
}
```

`initializeDeviceModel()` runs on the first click ("Enable private on-device AI" button in onboarding) and shows a progress bar. Single-turn only on-device, so every task is one self-contained prompt with JSON output.

### AI task catalogue

| Task | Tier | Where | Output |
|---|---|---|---|
| **Structure a trait** ("Dean hates spiders") | T1 | on-device | `{sentiment, object, category}` |
| **Suggest a value** | T1 | on-device | `{delta, reason}` → prior ± delta |
| **Smart add**: free text → form ("met Dean at DevFest, hates spiders, works at Acme") | T1 | on-device (no cloud fallback for free text; falls back to the manual form) | person + place + traits JSON |
| **News search** for a node | T0 | cloud + Google Search grounding | `[{headline, url, date, category, confidence}]` + grounding sources |
| **News relevance & action** (does this matter to me, given my traits and notes?) | T1 | on-device → pseudonymized cloud | `{importance 1–5, major: bool, why, action: congratulate\|gift\|reach_out\|ignore}` |
| **Trait from news** (a lasting fact? does it replace an existing one?) | T1 | on-device → pseudonymized cloud | `{trait: {text, sentiment: fact, object, category, asOf} \| null, supersedes?: traitIndex}` |
| **Structure my interesting fact** (onboarding) | T1 | on-device → pseudonymized cloud | `{sentiment, object, category}` |
| **Gift / gesture ideas** for reminders | T1 | on-device → pseudonymized cloud | 3 ideas with reasoning, from traits |
| **Draft my ask** (Reach intro message) | T1 | on-device → placeholder cloud | message using `[ME] [ASK] [TARGET]`, filled in locally |
| **Summarize a news article** | T0 | `PREFER_ON_DEVICE` | 1–2 lines |

**Grounding note:** results grounded with Google Search must render the returned search suggestions and source links (check the [grounding docs](https://firebase.google.com/docs/ai-logic/grounding-google-search) for the exact display rules).

## 4. Identity matching & faint connections

**Normalization (shared code):** emails are lowercased (Gmail: dots and `+tags` removed) · phones → E.164 with the user's region · socials → `platform:handle` (strip `@`, URLs, case) · names → NFKD, no diacritics, lowercase, sorted tokens · DOB → `YYYY-MM-DD`.

**Blind index:** `hmac = HMAC-SHA256(pepper, kind + ":" + normalized)`. The pepper is per world, in a server-only document (`_server/pepper`, rules deny every client; moving it to Secret Manager later changes one file), so only Functions can compute these. That stops anyone from brute-forcing hashed phone numbers out of a leaked index.
- `idx/` holds only **findable** profile facts.
- `shadowIdx/` holds the facts on nodes in people's maps (needed for sign-up backfill and non-user Reach targets). It's never exposed.

**Match rule** (your spec, made precise):
- Facts = {name, DOB, up to 2 contact addresses, up to 2 socials}.
- **Suggest "they have a profile"** when **≥ 4 facts match**, or **3 facts + ≥ 2 mutual connections**.
- **Veto** when a fact conflicts (both sides have a DOB and they differ).
- Rank multiple candidates by weight: email 4, phone 4, social 3, name+DOB together 3, name alone 1, mutual connection 1 each (max 3).
- **Search-to-add** requires **≥ 4 correct facts**, no exceptions. The response confirms the match and reveals only name + photo, never the other fields.

**Flow:**
1. Write a node → trigger `onNodeWrite` updates `shadowIdx` and `adj`, then calls `matchNode`.
2. If a candidate is found → `linkStatus: suggested` → UI chip: "They're on Tela: connect to their profile?"
3. Connect → `connectionRequests` (pending) + `edges` (faint) → B's inbox shows "A added you as *Friend*". B never sees A's traits, description or value.
4. B accepts → edge confirmed. B is prompted to add A with their own value. News Pull and Reach now use the link.

**Declines (product rule):** declining is quiet and you stay on the requester's map, but their closeness for you is capped (7, then 5, then 3 with each declined request; `cap` on their node, written only by Functions). They may ask again after 14 days while the cap is ≥ 5; below that only you can reconnect. Any connection lifts the caps. **Your Tela code** (`qr/{token}`, server-only) connects two people at once when scanned. **Find on Tela** needs ≥ 4 correct facts and reveals only name and role.

**Sign-up backfill:** `completeOnboarding` computes HMACs for **all** of the new user's facts (findable or not: they only ever reveal requests to the new user themselves), queries `shadowIdx`, and every node with ≥ 4 matching facts becomes a pending request in the new user's inbox ("6 people already have you on their map"). Nothing is revealed to the map owners until the new user accepts.

## 5. Map

- **Encoding:** circle = person, rounded square = place, ring/glow = Tela user, dashed edge = faint, node color = value. Use a sequential ramp from grey-blue (weak) to warm (strong), validated for contrast in light and dark. Size = mild function of value. LinkedIn = single node with a count badge; clicking it opens `linkedin.com/mynetwork`.
- **Layout:** `forceRadial(r = 40 + (10 − value)·28)` around "you", so ring distance *means* closeness. People attached through a place get a link force to that place.
- **Expand a Tela user:** callable `expandProfile(uid, depth ≤ 3)` checks a confirmed chain from you, then returns that user's confirmed, visible Tela-user connections (no values; edges colored by band only). Rendered dimmer by depth with a breadcrumb "You › Mom › Dev".
- **Reach overlay:** the chosen route is highlighted, everything else fades, and hop bands are drawn on the edges.

## 6. News Pull pipeline

1. **Select:** nodes with `newsPull` on, or value ≥ 8, not pulled in the last 20h. Max 10 per run (round-robin), to respect free-tier rate limits.
2. **Search (T0, cloud, grounded):** "Recent news (last 30 days) about *{name}*, *{org / city / website}*…" → JSON list + grounding sources. Only public disambiguators go into the prompt, never traits.
3. **Relevance (T1, on-device):** for each item, with private context (type, traits, description) → importance, `major`, why, action. `major` is reserved for very big life or org events: engagement or wedding, birth, death, moving city, new job or company, founding, acquisition or IPO, major award.
4. **Trait suggestion (T1, on-device):** the same item plus the node's current dated traits → at most one suggested trait, dated by the news (`asOf` = the item's date, not today), and whether it supersedes an existing trait. "Ellen is moving to Florida" → `Ellen lives in Florida` · `asOf 2026-11-28` · supersedes "lives in Boston". Accepting writes the trait with `source` = the URL and sets `until` on the superseded one. Nothing is added without a tap.
5. **Store + deliver:** dedupe by URL hash in `users/{uid}/news`, then increment the node's `newsUnread`.
   - **Default:** the item lives on the node only (badge on the map, the node card's News tab, a trait suggestion there).
   - **`major`:** also a notification (in-app + FCM push).
   - On the map, a node with unread news gets a small pulse, not a toast.
6. **Tela life events (P2):** users post milestones, which fan out to confirmed connections. This is the reliable source for "friend got married". They go through steps 3–5 exactly like web news.

## 7. Reminders

- Scheduled function, hourly: for users whose local time is 08:00, scan nodes with DOB (birthdays) and type rules (Parent → Mother's/Father's Day by locale, Partner → anniversary) where value ≥ `reminderMinValue` and days-until ∈ {10, 7, 5, 3}. Write a notification and send FCM.
- The function **does no AI** (rule compliance, and traits are private). When the user opens the reminder, the client generates gift ideas **on-device** from that person's traits.

## 8. LinkedIn import

User downloads LinkedIn's data export and drops in `Connections.csv` (First Name, Last Name, URL, Email Address, Company, Position, Connected On). Client-side parse → one LinkedIn place node; each row becomes a hidden person node at value 0.5 under it, **unless it matches an existing node** (LinkedIn URL / email / name + company), in which case it just enriches that node. Companies can be offered as new place nodes.

## 9. Crush

Callable `setCrush(targetUid)` (target must be a linked Tela user). It's stored only in server-only `crushes`.
- If the target has a crush on you → both notified "It's mutual 💘".
- Else, if the target has a **confirmed Partner edge (both sides marked each other Partner)** → "They're in a relationship."
- Else → nothing, ever.

Rate limit: 3 active crushes, changes at most once a day, so nobody can use it to probe relationship status.

**Partner heart (Nov 29).** The filled heart on a partner's star needs both sides: Functions (the node-write trigger, `lib/bond.ts`) set the server-only `bond: "partner"` on both stars when each has marked the other Partner on a confirmed link, and remove it when either side changes. Partner on your side only shows the ring without a heart. In the demo world, a synthetic person who has a crush on you says yes.

## 10. Reach (see 04)

Callable `reach(targetId, purpose?)` → loads `adj` into memory (cached), runs reverse hop-limited Bellman–Ford, returns the top 3 routes by first ask + the direct route + overall %. Bands only for other people's hops. Rate-limited to 30/hour. Target search covers Tela users (findable name/photo), **public entities** (e.g. Sergey Brin in the demo), and, for other non-users, shadow clusters the requester can already identify (≥ 4 facts, same rule as search-to-add).

## 11. Demo world & judge access

Full design in **`07-demo-world.md`**. In short:
- **Demo mode toggle** on any account switches the `world` claim. Your account then joins a separate Firestore database `demo` with about 1,000 realistic synthetic users, named in homage to CS/AI/internet pioneers.
- On first entry, a "you" template builds your demo map (family with your last name, friends, coworkers) plus 4 pending requests (backfill).
- **Sergey Brin** (public entity, public facts only) sits **≥ 4 degrees** away. The best route is via your hackathon friend Linus → Grace (early Google engineer and angel) → Dennis → Sergey, at about 50%.
- No banners or obvious fake contacts. Safety comes from structure: contacts masked by default, a hard no-outbound guard, no grounded search on synthetic people, a separate HMAC pepper. One disclosure line, placed by you.
- One `demo:teardown` script removes the database, resets claims and deletes guest accounts after judging.

## 12. Engineering principles (quick to build, solid to scale)

| # | Principle | Why it matters later | Hackathon cost |
|---|---|---|---|
| 1 | **Pure domain core** (`packages/core`): algorithm, matching, normalization, schemas, with no Firebase imports | Runs in browser, Functions or a future service; easy to test | ~0 (just where files go) |
| 2 | **Ports & adapters**: core depends on `GraphStore`, `IdentityIndex`, `EntityStore` interfaces; Firestore adapters now | Spanner Graph / Postgres later without touching core or UI | Small |
| 3 | **Write model vs read models**: user-owned docs are the only source of truth; `adj`, `idx`, `shadowIdx` are **derived projections** maintained by idempotent triggers and rebuildable by script | Projections can move to Spanner/BigQuery; bugs are fixed by rebuilding | Small |
| 4 | **World context** (`real` / `demo`) resolved once from the token | The same mechanism later supports regional databases or tenants | Small |
| 5 | **Shared zod contracts**; versioned callables (`reachV1`) | Client and server can't drift; safe evolution | Small |
| 6 | **Thin callables**: auth → App Check → rate limit → validate → service → mask output | Consistent security; services are reusable | ~0 |
| 7 | **Privacy by construction**: private fields only under owner-only paths; projections never copy traits or descriptions; AI tiers enforced in code; account deletion cascades everywhere | GDPR-ready; trust is the product | Small |
| 8 | **Config, not code**: model names, κ/λ/bands, feature flags (`DEMO_WORLD`, crush, LinkedIn) via Remote Config/env | Tune and kill-switch without redeploy | Small |
| 9 | **Tests where they pay**: Vitest on core, rules tests on the Emulator Suite (both databases), seed story assertions, one Playwright judge-path smoke test | Confidence while moving fast | Medium |
| 10 | **CI/CD**: GitHub Actions (typecheck, lint, test), Hosting preview channels per PR | Team scale | Post-hackathon if short on time |
| 11 | **Observability**: structured logs with requestId + world, Reach latency and graph-size metrics, AI telemetry (counts by tier and source, never content) | Operate real users safely | Minimal now |
| 12 | **Performance budgets**: Reach < 300 ms p95 at demo scale; map interactive < 2 s with 1k nodes; client loads the graph lazily by depth, never the whole network | Keeps it usable as it grows | Checked at gates |

## Reach ideas (Nov 29)

`reachIdeasV1({ day })`: up to three interesting people beyond your map, picked fresh each day (seeded by your uid and local date): public figures (entities not marked `kind: "org"`) and people with real pull (at least two people rate their gravity, averaging ≥ 7.5). For each, the best route (top 1, two or more intros); the map shows "You have a strong connection to the VP of Research at Riverbend AI" or "Kevin Bacon is 6 strong intros away" and opens Reach with that route lit (`/reach?to=<target>`). Same privacy as Reach: the number of intros and the weakest band, never anyone's ratings. Real world: only once Reach is unlocked.
