# 06 — Design direction (to be finalized in the Design step before any UI is built)

**Process agreed:** when we reach the frontend, we first **research** (game skill-tree UIs, network/HUD dashboards, graph-visualization showcases), then **propose a design** (style tile, map mock, key screens) for your approval, and only then build. This doc records the brief and the inspiration so that step starts with context.

## Inspiration (private reference, `docs/design/inspiration/`, gitignored, never published)

| # | Reference | What we take from it |
|---|---|---|
| 01 | Obsidian "knowledge graph brain" | Neon nodes on near-black. **Dense clusters** read as communities. **Hub notes** are bigger and brighter. **Orphans** are dim grey, set apart. Labels call out regions. |
| 02–03 | Assassin's Creed Origins skill tree | **Medallion nodes with icons**. Clean polyline connectors. **Labeled anchor hubs** at the edges (HUNTER / WARRIOR / SEER) with big numbers. **Lit vs unlit** states (acquired vs locked). A **tooltip card** on hover. |
| 04, 07 | Assassin's Creed Valhalla constellation skill map | **Star-field background**. Constellation lines with many small "star" vertices and fewer large icon nodes. **Color-coded regions radiating from a center node** (red / blue / gold). Thin bridges between regions. |
| 05 | Network map dashboard (blue) | **Side panel event feed**, **detail card** on select, grouped clusters, accent color for alerts. |
| 06 | HUD network map (teal) | **Concentric rings** around a center (radar), a thin glowing route line, side panels for indicators and an events log, a monospace HUD type. |

## How the references map onto Tela

| Tela concept | Visual idea (proposal, not final) |
|---|---|
| **You** | Center medallion (Valhalla's center node) |
| **Value (1–10)** | Distance ring (closer = stronger, like the HUD radar) **and** node color/glow (dim cool → bright warm "lit" gold, like an acquired skill) |
| **Domains** (family, friends, work, places) | **Sectors** radiating from you, each with its own constellation tint and a labeled anchor (like HUNTER / WARRIOR / SEER) |
| **Places** | Anchor hubs inside a sector. People attached through a place cluster around it |
| **Tela users** | Large icon medallions. Non-users are small "star" vertices |
| **Faint connections** | Unlit outline nodes + dashed, dim lines (a "locked skill") |
| **Reach route** | The path **lights up node by node**, like unlocking a skill path, with hop bands on the edges |
| **News on a node** | A small pulse + badge on the node (most news stays here). The node card's News tab holds the item and a **suggested dated trait** ("lives in Florida as of 11/28/2026") with accept / edit / dismiss. Only very big news reaches the app-wide feed |
| **Onboarding gate** | One short screen before the map exists: name, DOB, email, one interesting fact. The fact appears as the first lit trait on your center medallion |
| **Expanded profile map** | A neighbouring constellation fades in, dimmer by degree, with a breadcrumb |
| **News / reminders / inbox** | A HUD side panel (event-log style) with a detail card on select |
| **LinkedIn** | One anchor badge with a count, which opens LinkedIn |
| **People who've gone quiet** (no news or edits in a long time) | Dim grey, like the Obsidian orphans |

## Proposal (Nov 28): "Constellation", **approved Nov 28**, built in G1 (`apps/web/src/map/`)

**Page:** `docs/design/proposal/index.html` (self-contained; run the `design` preview, or `python -m http.server 5180 --directory docs/design/proposal`). It includes a live prototype on the real renderer with demo-shaped data.

| Question | Proposed answer |
|---|---|
| Color = value vs domain | **Stars = value** (color runs from unlit slate to lit gold, plus ring distance and size). **Sky = domain** (sector position, faint sector tint, line tint, big sector labels with count and average). A toggle in the prototype compares it with domain-colored stars |
| Shapes | You = gold octagon · person = star (glow and core grow with value) · Tela member = medallion with initials · place = hexagon with icon · public figure = diamond · faint = dashed outline · LinkedIn = one "in 312" tile |
| Layout | Custom d3 forces: a strong pull to the value ring and a weak pull to the sector angle. Collisions use star + label boxes and resolve sideways along the ring, so distance keeps meaning value and default-zoom labels never overlap. Settled synchronously (`warmupTicks`) before the first frame |
| Reach | Everything else dims to ~13%. The route lights hop by hop (~0.56 s each) with particles; your hop shows "YOU · 9", other hops show a band only. Panel: overall %, top-3 route cards (click to switch), the weakest hop, "Draft my ask" |
| News | Coral badge + pulse on the node; the node card's News tab holds the item, the on-device "why it matters", and the gold **suggested dated trait** card (Add / Edit / Dismiss, superseded fact kept as history). Only big news reaches the Feed |
| Panel | HUD tabs Feed / Node / Reach. The Feed is an event log plus the AI activity log with ⚡ on-device / ☁ cloud chips |
| Onboarding | "Light your star": 4 fields, the fact parsed on-device inline, "Open my map" |
| Mobile | Full-screen map framed on the inner rings, node card as a bottom sheet, tab bar |
| Renderer | **react-force-graph-2d 1.29** (force-graph 1.52, Canvas 2D) behind `GraphView`. The page's painters and forces become the G1 code. Sigma.js 4 is the escape hatch past ~2–3k visible nodes |
| Type | Inter + JetBrains Mono (OFL, self-hosted); Lucide icons (ISC) |
| Theme | Dark only. Ink on night is 17:1; muted labels ≥ 4.5:1 |

## Open design questions (answered by the proposal above, pending your OK)

1. **Color = value vs color = domain:** the spec says value is shown by color, while the Valhalla look colors by region. Proposal: hue/brightness carries **value**, and **sector position + icon + faint tint** carry domain. To be validated with mocks.
2. **2D vs 3D:** a 2D canvas/WebGL constellation is faster to build and read. 3D looks spectacular but is harder to use. Leaning 2D.
3. **Renderer:** `react-force-graph-2d` (fast to build, canvas glow) vs **Sigma.js** (WebGL, scales to 10k+ nodes) vs **PixiJS** (most game-like control). Either way the renderer sits behind a `GraphView` component interface, so it can be swapped.
4. Light theme? Probably dark-only for the hackathon, with accessibility contrast checked.

## Rules for the build

- **Original assets only.** Icons from an open set (Lucide / Phosphor / Tabler) and our own SVG medallion frames. No game art, fonts or screenshots in the app or the public repo.
- Value colors must pass contrast checks and still read for color-blind users (pair color with ring distance and size, never color alone).
- The map must stay legible at 300+ visible nodes: level-of-detail labels, cluster collapse, and the LinkedIn branch hidden by default.
