# Devpost write-up (draft)

Copy each section into the matching Devpost field. Written with "we"; switch to "I" if you're submitting solo.

---

## Project name

Tela

## Elevator pitch (200 characters max)

A private, living map of the people in your life, and the warmest chain of intros to anyone. Your notes stay on your device: Gemini Nano first, a name-free cloud fallback.

*(171 characters)*

## Try it out

- Live app: https://tela-be8bc.web.app (Chrome desktop; new accounts start in Demo mode)
- Code: https://github.com/MojTabax2/tela

---

## About the project

### Inspiration

Everyone knows the six degrees of Kevin Bacon. What nobody has is the map: who you actually know, how well, and which chain of friends would really pass your message along. LinkedIn tells you that you're "2nd degree" to someone through a person you met once at a conference. That route is worth almost nothing.

The data that would make a better map is the most private data there is: how close you feel to people, what they like, when their birthday is, who you have a crush on. We wanted a product where that data never has to leave your device to be useful. Firebase AI Logic's hybrid inference made that possible on the web for the first time.

### What it does

**Tela is a contact list on steroids.** You add the people and places in your life as stars on a night sky. Distance from you is closeness, your own private 0.5–10 rating; sectors are family, friends, work and community. Each star holds what you know: traits ("loves blue hydrangeas", "allergic to walnuts"), contacts, birthday, how you met.

- **Reach** finds the most likely chain of warm introductions to anyone on Tela or any public figure, scored by how likely each person on the way is to pass your ask along. In the demo, the best route to Sergey Brin goes through your friend Linus (about 50%), not the LinkedIn connection who works at Google (about 0.5%). Kevin Bacon is six strong introductions away. Every day the map suggests three people worth reaching ("You have a strong connection to the VP of Research at Riverbend AI").
- **A living map.** News Pull watches the public people and places you follow (grounded in Google Search) and the Tela posts of everyone else, then privately decides what matters to you. Very big news comes with next steps: Ada got engaged, so Tela offers *Draft a congratulations note* and *Engagement gift ideas*, written from your notes on Ada and what she shares with you on Tela. Birthday, holiday and "keep in mind" reminders arrive as web push.
- **Smart add.** Type "Met Dana Kim at NeurIPS, PM at Northwind, loves bouldering" and the form fills itself in, on your device.
- **The network.** When someone you've added joins Tela, matching on keyed hashes of the facts they chose to make findable links your stars. Connection requests, a private QR code that connects you on the spot, and a connection's own connections up to three links out.
- **A heart that means it.** A secret crush is only ever revealed if it's mutual, and a partner's star gets a filled heart only when you've both marked each other Partner.

### How we built it

**Hybrid inference is the privacy model, not a feature.** Every AI call goes through one router on top of Firebase AI Logic, and each task declares a privacy tier:

- **T0 public** (news search about public people and places): cloud only, grounded in Google Search.
- **T1 private** (anything touching your notes about a person: smart add, trait structuring, closeness and gravity suggestions, news relevance, congratulations notes, gift ideas, Reach "draft my ask"): `ONLY_ON_DEVICE` first, on Gemini Nano through Chrome's Prompt API. If the device can't answer, the prompt goes to the cloud (`ONLY_IN_CLOUD`, Gemini Flash-Lite) **pseudonymized**: names, emails, phones and dates become placeholders, and the answer is restored on the device.
- **T2 secret** (ratings, crushes): never sent to any model. Reach and matching are deterministic code on the server.

Each response's `inferenceSource` is logged, and an optional "Show how Tela's AI works" panel shows judges exactly what ran where and what was redacted. Structured output (JSON schemas generated from our zod contracts) works on-device and in the cloud, so a private task returns the same validated shape either way.

**Reach** is a probabilistic shortest path. Hop strength blends both people's ratings of each other (r_uv^0.4 · r_vu^0.6), a logistic curve turns that into the chance they pass your ask on, and each handoff costs a little. A reverse, hop-limited Bellman–Ford from the target finds the most likely route per first ask, exactly, in milliseconds. You see only strength bands for other people's hops, never their ratings.

**Stack:** React 19, Vite, TypeScript, Tailwind, react-force-graph (custom canvas painters for the constellation); Firebase Auth, Firestore (two databases: real and demo), Cloud Functions v2, Cloud Messaging, App Check, Hosting; Firebase AI Logic with Gemini Nano on-device and Gemini Flash-Lite in the cloud. A shared `packages/core` holds the domain logic and zod contracts used by both the app and the functions.

**Demo mode** runs on a separate database with a deterministic synthetic world of 1,005 people (profiles, ratings, life events, pending requests), generated by `packages/seed` and checked on every build: Sergey Brin is exactly 4 hops away and the calibrated routes hold; Kevin Bacon is exactly 6 strong hops away.

### Challenges we ran into

- **Making privacy and usefulness agree.** Matching needed to recognize people without anyone being able to look anyone up. We settled on keyed HMAC hashes of only the fields a user marks findable, a 4-fact threshold, and "Find on Tela" that requires you to already know 4 facts.
- **Pseudonymizing well enough to be useful.** A redacted prompt still has to make sense to the cloud model, and the answer has to come back with the right names in the right places.
- **Calibrating Reach** so it matches intuition: a warm 4-hop chain of close friends should beat a cold 1-hop shortcut, and a weak first hop should sink an otherwise great route.
- **A believable demo world.** Building a synthetic network that feels real while keeping a hand-written story intact took a deterministic generator, pruning rules, and checks on every build.

### Accomplishments that we're proud of

- The private path really is private: with on-device AI enabled, your notes about a person never leave your machine, and the app still works without it.
- Reach turns "six degrees" into a ranked, explained answer with the odds of each route.
- A map that's pleasant to look at and quick to use: spotlights, a connection's own connections, one-tap contact actions.

### What we learned

On-device models are good enough today for the small, structured, private tasks that make a personal app feel smart: reading a sentence into a form, judging whether news matters to you, drafting a short note. The cloud is still the right place for public, grounded search. Designing around that split from day one gave us a cleaner privacy model than any policy page could.

### What's next

- Android, with on-device inference through ML Kit.
- Graph storage at scale (Spanner Graph) for a Reach that spans millions of people.
- More sources for the living map (with consent), and keep-in-touch rhythms per person.
- Introducer credibility (gravity) in route scoring.

---

## Built with

`firebase` `firebase-ai-logic` `gemini-nano` `gemini` `chrome-prompt-api` `cloud-firestore` `cloud-functions` `firebase-authentication` `firebase-hosting` `firebase-cloud-messaging` `app-check` `react` `typescript` `vite` `tailwindcss` `zod` `d3-force`
