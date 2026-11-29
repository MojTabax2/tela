# 02 — Product scope: Tela

> Working name **Tela** (from the folder name; it means "web/fabric"). One-liner: *a contact list on steroids: a private, living map of everyone and everywhere in your life, and the warmest route to anyone you want to meet.*

## 1. The core idea in one paragraph

Each user owns a **private, weighted map** of their relationships. Nodes are **people** and **places** (orgs/contexts); edges carry a **value from 0.5 to 10**. Some nodes are real Tela users (shown differently). Tela keeps the map current (**News Pull**, **reminders**) and, most importantly, answers *"what's the best chain of warm introductions from me to X?"* across the whole network. That's Six Degrees of Kevin Bacon, ranked by how likely each chain is to actually work.

## 2. Modules (full vision)

### M1 — Sign-up & profile
- Fields: name, date of birth, contact info (multiple emails and phones), social handles (multiple), optional photo.
- **Profile gate:** nobody enters or explores the map until four things are filled in: **name, date of birth, one email, and one interesting fact about yourself**. Until then the app shows only onboarding (no Map, Reach, News or Inbox), and the server refuses map writes and network features too (03-architecture §2).
  - Google sign-in pre-fills the name and a verified email. A typed email counts for the gate, but it's used for matching only after a one-click verification.
  - The interesting fact becomes the first trait on your own node, structured **on-device**: the first hybrid-AI moment in the product. It's shown to confirmed connections (you can hide it), and Reach intro drafts can use it as an opener.
- **Names:** first name required, last name optional but encouraged (search and matching lean on it), for your own profile and for every person you add.
- **Fill in as much as possible ("lighting up"):** your star on the map has a gold arc that fills as your profile does (phone, extra emails, socials, city, work, school, bio, interests). The Me page shows a checklist with what each item is worth and why it helps. Every person's card shows how "charted" it is and the single most useful thing to add next. At least one **email or phone per person** is nudged hardest, because that's how Tela connects you when they join.
- **Soft unlocks:** Reach opens once your star is 60% lit and 5 people are on your map (always open in Demo mode).
- **Socials matter:** they're the strongest match signal, so they sit up front on Me and in the person form (several handles; paste a profile link or type @handle).
- **Your workplace joins your map:** saving a company on Me adds it as a work place node (or links an existing one) so coworkers can be attached through it. Changing it asks "new job (keep the old one) or same place, new name?".
- **Input checks everywhere:** names (letters only, any script), emails, phones (stored in international E.164 form, shown formatted), cities, social handles per platform, websites, birthdays (`packages/core/src/validate.ts`).
- **AI is invisible:** users never see on-device vs cloud, AI errors or an activity feed. A "Show how Tela's AI works" switch on Me reveals it (default on during judging, off afterwards).
- **Findability toggles per field** (e.g. findable by email and Instagram, but not by phone or DOB). Only findable fields enter the matching index.
- On sign-up, Tela runs **backfill matching** (M4). Any existing user or org map that already contains "you" with ≥4 matching facts creates a **faint connection** in your inbox to approve, edit and value.

### M2 — Nodes
**Places** (orgs and contexts):
- Fields: name, type, description, socials, website, **News Pull toggle**.
- Types (keep it short): `Work`, `Home`, `School`, `Conference`, `Work event`, `Family event`, `Community/Club`, `Other`. Plus one system place: **LinkedIn** (M8).

**People**:
- Fields: name, contact info, DOB, description, socials, **connection type**, **traits**, News Pull toggle.
- Connection types: `Partner`, `Family` (subtype: parent / child / sibling / grandparent / extended), `Close friend`, `Friend`, `Coworker`, `Business partner`, `Client`, `Mentor/Mentee`, `Classmate`, `Neighbor`, `Acquaintance`.
- **Traits** are one-liners ("Gitt likes blue flowers", "Dean hates spiders"). Stored as text plus a structured form (`{sentiment: likes|dislikes|fact, object, category}`) extracted **on-device**.
- A person can be attached to **you** directly or **through a place** (you → Acme Corp → Dean). Graph-wise, a place is a hub node. A person reached via a place gets an edge to the place, plus a direct edge to you if you set a value.

### M3 — Value of a connection
- Scale **0.5–10 in 0.5 steps**. 0.5 is reserved for auto-imported weak ties (LinkedIn), so values you set manually run 1–10.
- On create, Tela **suggests** a value (prior from connection type plus an **on-device** read of the description and traits), and you confirm or adjust with a slider.
- **Values are directional:** your value for Mom isn't Mom's value for you. Routing (M11) uses both when both exist.
- Node **color = value** (cool/grey for weak → warm/saturated for strong).

### M3b — Gravity (second private value)
- **Closeness** (the value above) answers "will they help me?". **Gravity** answers "how far can their help go?": how connected and influential someone is, how many doors they could open. Example: an a16z partner you've met once is gravity 7.5, closeness 1.5.
- Optional per person or place (0.5–10), private to you like closeness, never shown to the person or ranked publicly. Quietly suggested from "what they do" and your notes.
- **Map modes** (distance from you is always closeness, so stars never move): Closeness · Gravity (cool blue-white stars, grey = not rated) · Both (your line to them = closeness, the star = gravity) · Sector.
- **"Worth warming up"** in the Feed: gravity ≥ 7 and closeness ≤ 4, most untapped first.
- Later: Reach explanations ("Grace carries weight in investing"), then introducer credibility in route scoring, News Pull priority, keep-in-touch reminders.

### M4 — Identity matching & faint connections
- When you add a person or place, Tela checks it against existing profiles using **name, DOB, up to 2 contact addresses, up to 2 socials, and mutual connections**. If the evidence is strong enough, you see: *"They have a Tela profile — connect to it?"*
- Accepting sends the other user a **faint connection** (dashed edge) to approve. Once approved, the node becomes a profile node, you each keep your own value, and News Pull is offered.
- Matching uses **only fields the other user made findable**, and compares keyed hashes, never raw values (see 03-architecture).

### M5 — Search & add
- You can search for users and orgs to add them, but you must supply **≥4 correct facts** about them (anti-stalking). For example: name, an email, an Instagram handle, a DOB. A search never reveals profile data you didn't already provide; it only confirms a match.

### M6 — The map
- Force-directed graph, with you at the center. People are circles, places are rounded squares, Tela users get a ring/glow, faint connections show as dashed edges, and color shows value.
- **Click a Tela user to expand their map inside yours**, up to **3 degrees** out. Shown dimmer, and only what that user's visibility settings allow.
- Filters: by type, by value threshold, by place.

### M7 — News Pull
- Runs for nodes with the **toggle on** or **value ≥ 8**. Looks for news: job changes, launches, weddings, babies, moves, awards, press.
- **News lives on its node.** Most items show up as a notification badge on that person or place (on the map and in the node card's News tab), not in the app-wide notification center.
- **Only very big news is pushed app-wide** (notification center + push): engagement or wedding, a birth, a death, a move to another city, a new job or company, a founding, acquisition or IPO, a major award. Everything else stays on the node.
- **News becomes suggested traits.** Each item is reviewed for lasting facts about the node and offered as a dated trait to accept, edit or dismiss. *"Ellen announces she's moving to Florida"* → suggested trait **"Ellen lives in Florida as of 11/28/2026"** (dated by the news, linked to its source). Accepting a newer fact of the same kind (where they live, where they work) keeps the old one as history ("lived in Boston until 11/28/2026"). The review runs on-device, because it reads your private notes on that person.
- *Sources (realistic):* Google Search grounding through Firebase AI Logic (public web, including public posts Google indexes), the org's website and socials, and **Tela life events** (users post "got engaged", "new job", which flows to their approved connections; the most reliable source for "friend got married").

### M8 — LinkedIn branch
- Import your LinkedIn connections. They hang under a **LinkedIn place node** and are **not drawn individually**. The node shows a count, and clicking it opens LinkedIn. Anyone not already on your map gets value **0.5**. People already on your map get linked (LinkedIn URL added), not duplicated.

### M9 — Reminders
- Birthdays, plus Mother's/Father's Day for parents and anniversaries for partners. Notifications at **10, 7, 5 and 3 days** before, for high-value relations (default value ≥ 7, configurable).
- Each reminder comes with **gift / gesture ideas generated on-device from that person's private traits** ("Gitt likes blue flowers → order blue hydrangeas by the 12th").

### M10 — Crush
- Mark a Tela user as a crush. **Both are notified only if it's mutual.** If they have a confirmed partner, you're told they're unavailable. Otherwise nothing happens. Crush data is never readable by any client.

### M11 — Reach (the core)
- Search anyone on the platform and get the **top 3 introduction chains**, ranked by probability of success, with the strength of each hop and the weakest link highlighted. Then draft the intro request **on-device**.
- Must capture the tension you described: a 9-with-the-target intermediary who's a 1-with-you is a poor route, unless someone you're close to is close to them. Full design in `04-connection-algorithm.md`.

### M12 — Invites
- Invite people from your map (which pre-fills their faint connections once they join). The network effect drives Reach quality.

## 3. Privacy invariants (non-negotiable)

1. **Traits and descriptions are private to their author.** They're never shared, never shown to the person they describe, and **never sent to the cloud unredacted**. On-device AI only; if on-device is unavailable, the cloud gets a redacted version.
2. **Values are private to the rater** *(pending your answer)*. The routing engine reads them server-side, but users only see strength bands for other people's edges.
3. **Findability is opt-in per field**, and matching uses keyed hashes.
4. **Faint connections need approval** before anything is shared.
5. **Crush data is server-only.** "Unavailable" is shown only when the partner edge is confirmed by both partners.
6. Expanding someone's map shows only what their visibility settings allow (*pending your answer*).

## 4. Reality checks on the vision

| Ask | Reality | What we do |
|---|---|---|
| News from "every place including social media" | Not *our* terms: the **platforms' own Terms of Service**, which bind anyone using their sites. Meta/Instagram forbid automated collection without permission (their APIs are the only allowed route); X forbids crawling/scraping without written consent; LinkedIn's User Agreement forbids scraping (a court held hiQ breached it, 2022). Bulk-collecting posts about people who never signed up also raises privacy-law issues (GDPR/CCPA). | Google Search grounding (Google already indexes public posts) + org sites/RSS + **Tela life events** (consented). Later: official/open APIs (Bluesky AT Protocol, Mastodon, YouTube, X paid API). |
| LinkedIn connections pull | LinkedIn's API doesn't expose your connections. | **Import LinkedIn's own data export** (`Connections.csv`: name, profile URL, company, position, connected date). |
| Nightly run | Hackathon rule: all AI inference via Firebase AI Logic (a client SDK). | **Catch-up pull on app open** (if more than 20h since the last run) plus a "Pull now" button. A scheduled Cloud Function handles the non-AI parts (reminders, push). A true server-side nightly job is on the roadmap. |
| 6 degrees across everyone | Needs many users. | A **Demo mode** toggle switches your account into a separate, deletable database with ~1,000 realistic synthetic users. The demo goal is reaching **Sergey Brin** (public entity, ≥ 4 degrees away). See `07-demo-world.md`. |
| Mother's Day | Varies by country. | Set per user locale (default US: 2nd Sunday of May). |

## 5. Hackathon cut line

| Priority | In the demo |
|---|---|
| **P0 (must)** | Auth + **onboarding gate** (name, DOB, email, one interesting fact) with findability toggles · add person/place with traits · AI value suggestion (on-device) · **map** with value colors and profile-node styling · identity match → faint connection → approve · **Reach** with top-3 routes and explanations · on-device intro draft · News Pull (grounded cloud search → on-device relevance against traits → **news badge on the node**, big news pushed, **dated trait suggestions**) · birthday reminders with on-device gift ideas · privacy router + inference badge · seeded demo world · hosted on Firebase |
| **P1 (should)** | Expand a profile node's map (3 degrees) · LinkedIn CSV import → LinkedIn node · sign-up backfill of faint connections · crush matching · web push (FCM) · natural-language quick add ("met Dean at DevFest, hates spiders" → filled form, on-device) |
| **P2 (roadmap slide)** | True nightly server pull · Mother's/Father's Day by locale · life-event posting · Spanner Graph backend for scale · Android/iOS apps |

## 6. Questions answered during planning

1. Platform and stack → **Web (Chrome), React + Vite + TS**
2. Time → **plan everything, with ship gates you can stop at** (`05-dev-plan.md`)
3. Values visible to the person rated? → **No. Private to the rater; others see bands only**
4. What does expanding someone's map reveal? → **Only their confirmed Tela-user connections who are visible in network**

Still to confirm by reading the official rules yourself: content/data rules, new-project requirement, bonus challenges, video host.
