# 01 — Hackathon scope: #BuildHybridAI 2026

> Sources: Devpost public API (`devpost.com/api/hackathons?search=BuildHybridAI`), mirror listings (Internshala, HireToday, dapp.ing, StartupGrantsIndia) and the Firebase AI Logic docs, read 2026-11-28.
> **The official rules page (`firebasehybridaihackathon.devpost.com/rules`) blocks automated readers, so nothing below is from the official rules.** Open it yourself before submitting and check the items marked ⚠.

## The event

| | |
|---|---|
| Name | #BuildHybridAI 2026, run by Google / Firebase on Devpost |
| Theme | "Build generative AI or full-stack applications that combine **on-device and cloud inference** using the **Firebase AI Logic Hybrid Inference SDK**" |
| Platforms | Web (Chrome), Android, iOS |
| Hard rule (mirror text ⚠) | "All AI inference must use Firebase AI Logic" |
| Submission window | Nov 11 – **Nov 30, 2026, 2:00 PM PT** (= 22:00 UTC) |
| Time left (from Nov 28) | About 2 days, so plan on 1 day of building plus a buffer for the video and submission |
| Judging | Dec 9–16, 2026 (one source only) |
| Winners | Dec 21, 2026 (one source only) |
| Registrations | ~6,000 (Devpost API), so you need to stand out |

## What to submit (mirror text ⚠)

1. A **working demo** (for us: a hosted URL)
2. A **public open-source repo with a license** (MIT is the easy choice)
3. A **demo video of up to 3 minutes**
4. A **project description**

## Judging criteria (no weights published)

1. **Technological implementation and use of Firebase AI Logic hybrid inference**
2. **Design and completeness of the product experience**
3. **Potential impact**
4. **Quality and creativity of the idea**

## Prizes ($30,000 total, 6 cash prizes)

| Prize | Amount |
|---|---|
| Grand Prize | $10,000 |
| 1st Runner-up | $7,000 |
| 2nd Runner-up | $4,000 |
| Best Web / Chrome app | $3,000 |
| Best Android app | $3,000 |
| Best iOS app | $3,000 |

Top winners also get an interview with the Firebase team and a feature on the Firebase blog. (A couple of mirrors claim a single $10k or $30k prize. The 6-prize split matches Devpost's own count of six cash prizes.)

**Eligibility:** individuals, teams and organizations, all members above the age of majority, with some countries excluded ⚠ (check that yours is allowed).

## What the platform can do right now (Firebase docs, Nov 2026)

| | Web (Chrome) | Android | iOS |
|---|---|---|---|
| On-device engine | Chrome Prompt API (Gemini Nano) | ML Kit Prompt API (Gemini Nano / AICore) | Apple Foundation Models |
| Status | Supported (Chrome desktop 139+, JS SDK 12.5+) | Experimental, specific devices only | Experimental, needs Apple Intelligence |
| On-device context | **9,216 tokens** | 4,000 | 4,096 |
| JSON / enum structured output on-device | **Yes** | Partial | "Coming soon" |
| Image input on-device | Yes (JPEG/PNG inline) | 1 bitmap | No |
| Multi-turn chat on-device | No (single-turn only) | No | — |
| Tools / Google Search grounding | Cloud only (`ONLY_IN_CLOUD`) | Cloud only | Cloud only |

Key Web API facts we'll build on:
- `getGenerativeModel(ai, { mode: InferenceMode.PREFER_ON_DEVICE | ONLY_ON_DEVICE | PREFER_IN_CLOUD | ONLY_IN_CLOUD, onDeviceParams, inCloudParams })`
- `model.initializeDeviceModel(progressCb)` must be called **after a user gesture** (a click)
- `result.response.inferenceSource` returns `ON_DEVICE` or `IN_CLOUD`, so we can **show judges which side answered**
- Default cloud fallback model is `gemini-3.5-flash-lite` (JS SDK 13+), which can be overridden with `inCloudParams.model`
- Chrome setup for on-device: enable `chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`, restart, and the model downloads on first use (takes minutes)
- App Check is auto-enforced for AI Logic; use the debug provider on localhost

## What this means for Tela

1. **Build for Web (Chrome).** It has the most capable on-device path (largest context, JSON output), judges can open a URL with no install, and it's eligible for the Best Web/Chrome prize as well as the grand prizes.
2. **Make hybrid inference the core of the product, not a feature tacked on.** Tela holds very private data (private notes and traits about people, birthdays, crushes). That gives a natural rule: **private data is processed on-device, and the cloud only sees public or redacted data.** We'll build an explicit "privacy router" around Firebase AI Logic and show the `inferenceSource` badge in the UI. This lines up directly with judging criterion 1.
3. **Every AI call goes through Firebase AI Logic**, including the News Pull. That means no Genkit or server-side Gemini SDK for inference. Cloud Functions do only non-AI work: matching, routing math, reminders, push notifications.
4. **Judges may not have the Chrome flag turned on.** The app must fall back to the cloud gracefully, with a redacted prompt, and the video must show the on-device path running (the badge, plus DevTools offline / airplane mode).
5. **Depth beats breadth.** Two days is enough for a polished core loop (profile → add people/places → map → **Reach** routing → hybrid AI features) plus a seeded "demo world". Everything else gets designed and shown as a roadmap.
6. **Demo mode uses a separate, deletable database** (`07-demo-world.md`) with a realistic synthetic network. The Reach target, **Sergey Brin**, appears with public facts only. There are no in-flow banners; there's one disclosure line in the app, plus the README and Devpost text. The target can be swapped if the rules object.
7. ⚠ The official rules page (https://firebasehybridaihackathon.devpost.com/rules) **won't load in automated browsers**. Paste its text into `docs/rules.md` so it can be checked for: content/privacy and third-party-rights clauses (real person as demo target, data about third parties), whether the project must be new, the bonus challenges, and the video host.
