# Submission checklist (deadline Nov 30, 2026, 2:00 PM PT)

Submit by **1:00 PM PT**, then use the last hour only to edit text.

## Already done

- [x] Live app deployed: https://tela-be8bc.web.app
- [x] New sign-ins start in Demo mode (`DEMO_DEFAULT_ON=true` in `functions/.env.prod`)
- [x] Demo database reseeded (1,005 people; Sergey Brin 4 hops, Kevin Bacon 6 strong hops)
- [x] "Show how Tela's AI works" on by default (`VITE_AI_INSIGHTS_DEFAULT=true`)
- [x] Public repo with an Apache-2.0 license (LICENSE + NOTICE): https://github.com/MojTabax2/tela
- [x] README with the judge tour and how hybrid inference is used
- [x] Devpost text drafted: [devpost.md](devpost.md)
- [x] Video script: [video-script.md](video-script.md)

## You

1. **Read the official rules** (https://firebasehybridaihackathon.devpost.com/rules) and paste them into `docs/rules.md`. Check: real public figures in demo data (Sergey Brin, Kevin Bacon, the President of France, public facts only), whether the project must be new, any bonus challenges, where the video must be hosted, eligibility for your country.
2. **Judge path, live, in a clean Chrome profile** (guest is fine):
   - Sign in → you're in Demo mode → onboarding (4 fields) → the map opens.
   - Reach ideas → one opens Reach with the route lit.
   - Reach → Sergey Brin (Linus ≈ 50%) and Kevin Bacon (6 hops, all strong).
   - Feed → Ada's engagement → *Draft a congratulations note* and *Engagement gift ideas* (live AI).
   - Mary → Secret crush → "It's mutual" → Edit → Partner → the heart fills in.
   - Inbox → open a request → Accept.
   - Me → Demo mode off and on.
   - Repeat once with the on-device flag on (`chrome://flags/#prompt-api-for-gemini-nano-multimodal-input`) and **Enable private on-device AI**.
3. **Push on a real device**: Me → Notifications on this device → wait for a reminder or accept a request from another account.
4. **Record the video** (≤ 3:00) following [video-script.md](video-script.md); upload to YouTube.
5. **Devpost**: create the submission, paste [devpost.md](devpost.md), add the video link, the live URL, the repo link, and 3–5 screenshots (map, Reach to Sergey Brin, Kevin Bacon route, Feed next steps, AI activity panel). Choose the **Web / Chrome** category.
6. Submit before 1:00 PM PT.

## After judging (≈ Dec 21)

Teardown (`docs/05-dev-plan.md` §T): set `DEMO_DEFAULT_ON=false` and `VITE_AI_INSIGHTS_DEFAULT=false`, redeploy, then remove the demo database and guest accounts.
