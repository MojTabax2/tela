# Tela

**A private, living map of the people in your life, and the warmest chain of introductions to anyone.**

Built for **#BuildHybridAI 2026** with **Firebase AI Logic hybrid inference**. Everything private about the people you know (your notes, their traits, birthdays, crushes) is processed by the on-device model (Gemini Nano in Chrome). The cloud only ever sees public data, or a prompt with every name, email, phone and date replaced by a placeholder.

**Try it:** https://tela-be8bc.web.app (Chrome on desktop). New accounts start in **Demo mode**: a synthetic network of 1,005 people built for the judging window.

## For judges: a 5-minute tour

Every AI step below says where it runs. The **AI activity** log (at the bottom of the Feed panel on the map, and on Me) tags each call **On-device**, **Cloud · search** or **Cloud · redacted**, with what was removed.

1. **Sign in** with Google or as a guest. You land in Demo mode. Fill in the four onboarding fields (name, birthday, email, one interesting fact) and your map opens.
2. **The map.** You're the gold star in the middle. Distance is closeness (your private 0.5–10 rating), the four sectors are family, friends, work and community.
   - **Single click** a star for their card; **double click** someone on Tela (Linus Engelbart) to see *their* connections around them, up to 3 links from you. Esc or a double click on empty sky takes you back.
   - **Double click a sector** (or a place like Northwind Labs) to spotlight it and everything tied to it.
   - **Reach ideas · today** (top left): three people worth reaching, picked fresh each day. Click one.
3. **Reach.** Pick **Sergey Brin**: three routes, each scored by how likely every person on the way is to pass your ask along. The best goes through your friend Linus (≈ 50%), not the LinkedIn connection who works at Google (≈ 0.5%). Then try **Kevin Bacon**: six strong, warm introductions away (a nod to the six degrees). "Draft my ask" writes the message to the first person, privately (*On-device*).
4. **News** (top bar) → **Pull now**: both halves of hybrid in one click. The web search for the public places on your map (Stanford, Google) runs in the cloud, grounded in Google Search (*Cloud · search*, with sources). Each new story is then checked on your device for whether it matters to you (*On-device*).
   - Big news from your people comes with next steps: Ada got engaged, so *Draft a congratulations note* and *Engagement gift ideas*, written from your notes on Ada and what she shares with you on Tela (*On-device*). Birthdays coming up get gift ideas from traits ("Loves blue hydrangeas").
5. **Smart add** (Person, on the map): "Met Dana Kim at NeurIPS, PM at Northwind Labs, loves bouldering" → **Fill in the form** (*On-device*; Gemini Nano can take up to half a minute).
6. **Inbox.** Four people already have you on their map. Open one to see how you're connected, then accept or decline.
7. **Secret crush** (on Mary's card): it's mutual in the demo, and her star gets an empty heart. Mark each other Partner and it fills in. Ratings and crushes never go to any model.
8. **The private fallback** (*Cloud · redacted*). When Gemini Nano is ready, Chrome keeps every private task on your device, Incognito included. To see what a machine without it does, open the same link in a browser without Gemini Nano (for example Firefox), continue as guest, and run Smart add or "Draft my ask" again. The log shows the call went to the cloud and how many names, emails, phones and dates were replaced before the prompt left your device.

**On-device AI (optional).** Recent Chrome desktop versions include the Prompt API: the **Private on-device AI** card in the Feed shows when Gemini Nano is ready, or offers **Enable private on-device AI** if it needs a download (once). On older versions (139+), enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input` and restart Chrome first. Without it, everything still works: private tasks go to the cloud with names, emails, phones and dates replaced by placeholders, and the answer is restored on your device.

## How Tela uses hybrid inference

Every AI call goes through one privacy router (`apps/web/src/ai/router.ts`) on top of Firebase AI Logic (`getGenerativeModel` with `InferenceMode`). Each task declares a privacy tier, and the tier decides where it may run:

| Tier | What it sees | Where it runs | Tasks |
|---|---|---|---|
| **T0 public** | Public names and organizations only | Cloud, grounded in Google Search (`ONLY_IN_CLOUD`) | News search about the people and places you follow |
| **T1 private** | Your notes, traits, birthdays, what people share with you | **On-device first** (`ONLY_ON_DEVICE`, Gemini Nano). If the device can't answer: cloud (`ONLY_IN_CLOUD`) with a **pseudonymized** prompt, restored locally | Smart add, structure a trait, suggest closeness and gravity, news relevance, congratulations and condolence notes, gift ideas, Reach "draft my ask", reviewing your own posts |
| **T2 secret** | Ratings, crushes | **Never sent to any model.** Deterministic code only | Reach routing, matching, crush matching |

- The pseudonymizer (`apps/web/src/ai/pseudonymize.ts`) swaps names, emails, phones and dates for stable placeholders (`[P1]`, `[EMAIL1]` …) and restores them in the answer. Each task lists its own entities (Smart add masks every proper noun in your sentence).
- Each answer records `inferenceSource` (`ON_DEVICE` / `IN_CLOUD`), shown in the AI activity panel with the redaction counts.
- Structured output (JSON schema from zod) works both on-device and in the cloud, so a private task gets the same validated shape either way.

## What's in it

- **Your map**: people and places, closeness and gravity (two private ratings), traits, contacts, birthdays. Smart add from one sentence; LinkedIn CSV import.
- **Reach**: the most likely chain of warm introductions to anyone on Tela or any public figure, computed server-side on everyone's private ratings, showing only strength bands for other people's hops (`packages/core/src/reach.ts`, [docs/04](docs/04-connection-algorithm.md)).
- **A living map**: News Pull (grounded search for public people and places, Tela posts for everyone else), very big news with next steps, birthday and holiday reminders, "keep in mind" nudges, web push.
- **The network**: identity matching on keyed hashes of findable facts only (≥ 4 matching facts), connection requests with decline rules, a private QR code that connects you on the spot, Find on Tela (you must already know 4 facts), and seeing a connection's own connections up to 3 links out.
- **Your news**: post a life update for your connections (it fades after 2 weeks and can become a trait); "just got engaged to Mat" links you to Mat.
- **Romance**: a secret crush (only ever revealed if it's mutual), pink-to-violet rings, and a heart that fills in only when you've both marked each other Partner.

## Demo mode

Demo mode switches your account to a separate database (`demo`) holding a synthetic network: 1,005 people with profiles, ratings, life events and history, generated deterministically (`packages/seed`). People, contact details and relationships there are fictional. Public figures (Sergey Brin, Kevin Bacon, the President of France) appear with public facts only, and nobody in the synthetic world is a real person. Turn it off on Me to use the real network; your real data never mixes with the demo. Details: [docs/07-demo-world.md](docs/07-demo-world.md).

## Architecture

```
apps/web          React 19 + Vite + TypeScript, Firebase JS SDK (Auth, Firestore, Functions, AI Logic, Messaging)
functions         Cloud Functions v2: Reach, matching, connections, crush, reminders, push (no AI inference here)
packages/core     Pure domain logic and shared zod contracts: Reach, matching facts, validation, news
packages/seed     The deterministic demo world (and its checks: Sergey 4 hops, Kevin Bacon 6 strong hops)
tests/rules       Firestore security rules tests (emulator)
rules/            Rules template → firestore.rules + firestore.demo.rules
```

- Private data lives under `users/{uid}`, readable only by you. Ratings are projected server-side into `adj/{uid}` (server-only) for Reach; nobody can read another person's ratings.
- Matching compares HMAC-SHA256 keyed hashes of the facts people chose to make findable; the key never leaves the server.
- More: [docs/03-architecture.md](docs/03-architecture.md).

## Reach in ten lines

1. Hop strength s(u→v) = r_uv^0.4 · r_vu^0.6 when both people rated each other, 0.85 × the one rating otherwise, × 0.8 while the link is unconfirmed.
2. Chance they pass your ask on: p(s) = 1 / (1 + e^(−0.9 (s − 5))).
3. Every handoff costs a little: λ = 0.85 per extra hop.
4. A route works with P = Π p(s_i) · λ^(hops − 1).
5. cost = −ln(p · λ) ≥ 0, so the most likely route is the cheapest.
6. One reverse, hop-limited Bellman–Ford from the target (≤ 6 hops) finds it exactly.
7. Tela keeps the best route per first ask (who you message first), top 3.
8. "Overall" is the chance at least one of them works.
9. You see your own first-hop rating and only a band (strong / good / fair / weak) for everyone else's.
10. Calibrated so a warm 4-hop chain beats a cold 1-hop LinkedIn shortcut ([docs/reach-calibration.mjs](docs/reach-calibration.mjs)).

## Run it locally

See [docs/setup.md](docs/setup.md).

```powershell
npm install
```
```powershell
npm run emulators
```
```powershell
node scripts/demo-seed.mjs
```
```powershell
npm run dev
```

Tests: `npm test` (core, seed, functions, web) and `npm run test:rules` (security rules on the emulator).

## Docs

1. [Hackathon scope](docs/01-hackathon-scope.md)
2. [Product scope](docs/02-product-scope.md)
3. [Architecture](docs/03-architecture.md)
4. [Connection algorithm ("Reach")](docs/04-connection-algorithm.md)
5. [Dev plan](docs/05-dev-plan.md)
6. [Design direction](docs/06-design-direction.md)
7. [Demo world](docs/07-demo-world.md)

## License

Copyright 2026 Mojtaba Javid. Licensed under the [Apache License 2.0](LICENSE); see [NOTICE](NOTICE).
