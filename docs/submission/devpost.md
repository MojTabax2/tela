# Devpost submission

Copy each section into the matching Devpost field. Preview the About section on Devpost once, so you can check the math renders.

---

## Project name

Tela

## Elevator pitch (200 characters max)

A private, living map of the people in your life, and the warmest chain of intros to anyone. Your notes stay on your device: Gemini Nano first, a name-free cloud fallback.

---

## About the project

````markdown
## Inspiration

I'm the founder of CLYTE, and I'm raising a pre-seed round. In June 2026 I went to NYC Tech Week with one goal: play six degrees of Kevin Bacon with Marc Andreessen and Ben Horowitz. Who could I befriend there who sits closest to the a16z partners, so the next introduction would be an easy one?

The adventure worked. I met Anish Acharya, had a short chat, and left with his email. But the whole week I kept thinking: there should be a way to *see* this. Through the people I already know, what's the strongest chain of warm introductions to the person I want to meet? And who's the coolest person I'm only a few warm intros away from?

That's Tela, and this hackathon was a great excuse to make it real. Building it, I noticed something else: unlike most social networks, Tela rewards real friendship. A route only works if the relationships along it are warm, so the app nudges you to remember birthdays, celebrate people's big news and keep in touch. It promotes making real friends, emotional openness, and caring about the people in your life.

## What it does

Tela is a contact list on steroids. You add the people and places in your life as stars on a night sky. Distance from you is closeness, your own private 0.5–10 rating, and the sectors are family, friends, work and community. Each star holds what you know about them: traits ("loves blue hydrangeas", "allergic to walnuts"), contacts, birthday, how you met.

- **Reach** finds the most likely chain of warm introductions to anyone on Tela or any public figure. In the demo, the best route to Sergey Brin goes through your friend Linus (about 50%), not the LinkedIn connection who works at Google (about 0.5%). Kevin Bacon is exactly six strong introductions away. Every day the map suggests three people worth reaching, like "You have a strong connection to the VP of Research at Riverbend AI".
- **A living map.** News about the people and places you follow (grounded in Google Search for public figures, Tela posts for everyone else) is privately checked for whether it matters to you. Very big news comes with next steps: Ada got engaged, so Tela offers *Draft a congratulations note* and *Engagement gift ideas*, written from your notes on Ada and what she shares with you on Tela. Birthday, holiday and "keep in mind" reminders arrive as web push.
- **Smart add.** "Met Dana Kim at NeurIPS, PM at Northwind Labs, loves bouldering" fills in the whole form, on your device.
- **The network.** When someone you've added joins Tela, they're matched on keyed hashes of the facts they chose to make findable. Then come connection requests, a private QR code that connects you on the spot, and a connection's own connections up to three links out.
- **A heart that means it.** A secret crush is only ever revealed if it's mutual, and a partner's star gets a filled heart only when you've both marked each other Partner.

## How I built it

**Hybrid inference is the privacy model, not a feature.** Every AI call goes through one router on top of Firebase AI Logic, and each task declares a privacy tier:

- **T0 public** (news about public people and places): in the cloud, grounded in Google Search.
- **T1 private** (anything touching your notes about a person: smart add, trait structuring, closeness and gravity suggestions, news relevance, congratulations notes, gift ideas, Reach's "draft my ask"): `ONLY_ON_DEVICE` first, on Gemini Nano through Chrome's Prompt API. If the device can't answer, the prompt goes to the cloud (`ONLY_IN_CLOUD`, Gemini Flash-Lite) **pseudonymized**: names, emails, phones and dates become placeholders like `[P1]`, and the answer is restored on the device.
- **T2 secret** (ratings, crushes): never sent to any model. Reach and matching are deterministic code on the server.

Every answer records its `inferenceSource`, and a "Show how Tela's AI works" panel shows what ran where and what was redacted. Structured output (JSON schemas generated from shared zod contracts) works on-device and in the cloud, so a private task returns the same validated shape either way.

**Reach** is a probabilistic shortest path. The strength of a hop blends both people's private ratings of each other:

$$ s_{u \to v} = r_{uv}^{0.4} \, r_{vu}^{0.6} $$

A logistic curve turns strength into the chance that person passes your ask along, and every handoff costs a little ($\lambda = 0.85$):

$$ p(s) = \frac{1}{1 + e^{-0.9\,(s - 5)}} \qquad P(\text{route}) = \lambda^{\,h-1} \prod_{i=1}^{h} p(s_i) $$

With cost $-\ln\big(p(s)\,\lambda\big) \ge 0$, the most likely route is the cheapest one, so a reverse, hop-limited Bellman–Ford from the target (up to 6 hops) finds it exactly, in milliseconds, keeping the best route per first ask. You see your own first-hop rating and only a strength band (strong, good, fair, weak) for everyone else's hops, never their numbers.

**Stack:** React 19, Vite, TypeScript, Tailwind and react-force-graph with custom canvas painters for the constellation; Firebase Authentication, Cloud Firestore (two databases, real and demo), Cloud Functions, Cloud Messaging, App Check and Hosting; Firebase AI Logic with Gemini Nano on-device and Gemini Flash-Lite in the cloud. A shared `packages/core` holds the domain logic and contracts used by both the app and the functions.

**Demo mode** switches your account to a separate database with a deterministic synthetic world of 1,005 fictional people (profiles, ratings, life events, pending requests). Every build checks the story: Sergey Brin is exactly 4 hops away and the calibrated routes hold, and Kevin Bacon is exactly 6 strong hops away.

**Built during the submission period.** Tela is a new project, started on November 28, 2026, with no pre-existing code. I built it with an AI coding agent (Claude Code).

## Challenges I ran into

- **Privacy versus finding people.** Matching has to recognize someone without letting anyone look anyone up. I settled on keyed HMAC hashes of only the fields a user marks findable, a 4-fact threshold, and a "Find on Tela" that requires you to already know 4 facts about the person.
- **Pseudonymizing well enough to be useful.** A redacted prompt still has to make sense to the cloud model, and the names have to come back in the right places. One late bug: the model split a masked name `[P2]` into `[P2_FIRST]` and `[P2_LAST]` on its own, so the restore step now handles that too.
- **Calibrating Reach** so it matches intuition: a warm 4-hop chain of close friends should beat a cold 1-hop shortcut, and a weak first hop should sink an otherwise great route.
- **A shared demo world.** Every judge starts from the same template map, so each new account quietly became a shortcut between the story's people. Routing in the demo now goes only through the synthetic network, plus you.

## Accomplishments that I'm proud of

- The private path really is private: with on-device AI, your notes about a person never leave your machine, and the app still works without it.
- Reach turns "six degrees" into a ranked, explained answer with the odds of each route.
- A complete product, not a demo of one feature: onboarding, map, Reach, news, reminders, inbox, matching, push and a full demo world.

## What I learned

On-device models are good enough today for the small, structured, private tasks that make a personal app feel smart: reading a sentence into a form, judging whether news matters to you, drafting a short note. The cloud is still the right place for public, grounded search. Designing around that split from day one gave me a cleaner privacy model than any policy page could.

## What's next for Tela

- Android, with on-device inference through ML Kit.
- A graph database (Spanner Graph) so Reach can span millions of people.
- More sources for the living map, with consent, and keep-in-touch rhythms per person.
- Introducer credibility (gravity) in route scoring.
````

---

## Built with (24 tags)

`firebase` `firebase-ai-logic` `gemini-nano` `gemini` `chrome-prompt-api` `google-search-grounding` `cloud-firestore` `firebase-cloud-functions` `firebase-authentication` `firebase-hosting` `firebase-cloud-messaging` `firebase-app-check` `recaptcha-enterprise` `cloud-scheduler` `react` `typescript` `vite` `tailwindcss` `zod` `zustand` `react-force-graph` `d3` `node.js` `vitest`

## "Try it out" links

- https://tela-be8bc.web.app
- https://github.com/MojTabax2/tela

---

## Explain how your project meets the main technology requirement

```text
Tela is a Web (Chrome) app whose AI runs entirely on Firebase AI Logic hybrid inference. Every AI call goes through getGenerativeModel from the Firebase JS SDK (firebase/ai; see apps/web/src/ai/models.ts and apps/web/src/ai/router.ts), with the inference mode chosen by how private the task is:

- Private tasks (smart add, trait structuring, closeness and gravity suggestions, news relevance, congratulations notes, gift ideas, Reach's "draft my ask") run ONLY_ON_DEVICE on Gemini Nano through Chrome's Prompt API. If the device can't answer, they run ONLY_IN_CLOUD on gemini-3.5-flash-lite with a pseudonymized prompt (names, emails, phones and dates replaced by placeholders), and the answer is restored on the device.
- Public news search runs in the cloud with Grounding with Google Search.
- Ratings and crushes are never sent to any model.

Each response's inferenceSource (ON_DEVICE or IN_CLOUD) is logged and shown in the in-app AI activity panel, together with what was redacted.

Other Firebase products: App Check (reCAPTCHA Enterprise, enforced on every callable function), Authentication (Google, email link, guest), Cloud Firestore (separate real and demo databases, protected by tested security rules), Cloud Functions (Reach routing, identity matching, connections, reminders), Cloud Messaging (web push) and Hosting.
```

## Testing instructions or credentials

```text
No credentials needed.

1. Open https://tela-be8bc.web.app in Chrome on a desktop.
2. Click "Continue as guest" (or sign in with Google). New accounts start in Demo mode: a synthetic network of 1,005 fictional people.
3. Fill in the four onboarding fields (any name, a birthday, an email such as you@example.com, and a fun fact). Your demo map opens with 26 people.

Where the AI runs: the "AI activity" log (bottom of the Feed panel on the map, and on Me) tags every call On-device, Cloud · search or Cloud · redacted, and shows what was removed.

Things to try:
- News (top bar) > Pull now: both halves of hybrid in one click. The web search for the public places on your map runs in the cloud, grounded in Google Search (Cloud · search, with sources). Each new story is then checked on your device for whether it matters to you (On-device).
- News > Ada's engagement > "Draft a congratulations note" and "Engagement gift ideas" (private, On-device).
- Person > Smart add: describe someone in one sentence > "Fill in the form" (private, On-device; Gemini Nano can take up to half a minute).
- Reach: pick Sergey Brin (three routes; the best goes through your friend Linus, about 50%) or Kevin Bacon (six strong intros). "Draft my ask" writes the first message privately (On-device). On the map, the "Reach ideas · today" cards open a route directly.
- Map: double-click Linus to see his connections; double-click a sector or a place to spotlight it; press Esc to go back.
- Mary's card > "Secret crush": it's mutual. Edit > Partner > the heart fills in. Ratings and crushes never go to any model.
- Inbox: open a request to see how you're connected, then Accept.

The private fallback (Cloud · redacted): when Gemini Nano is ready, Chrome keeps every private task on your device, Incognito included. To see what a machine without it does, open the same link in a browser without Gemini Nano (for example Firefox), continue as guest, and run Smart add or "Draft my ask" again. The log shows the call went to the cloud and how many names, emails, phones and dates were replaced before the prompt left your device.

On-device AI: recent Chrome desktop versions include the Prompt API. The "Private on-device AI" card in the Feed shows whether Gemini Nano is ready, and offers "Enable private on-device AI" if it needs a download. On older Chrome versions, turn on chrome://flags/#prompt-api-for-gemini-nano-multimodal-input and restart.

Me > "Reset demo" restores the starting state.
```

## URL to your open-source license

https://github.com/MojTabax2/tela/blob/main/LICENSE
