# 04 — The connection algorithm ("Reach")

> Question: **"Who should I ask first, and through whom, to get introduced to X?"**
> Answer: the chain of favors with the **highest probability that every person in it actually passes the request on**, at most 6 hops long, with alternatives that start from different people.

---

## 1. What the research says (and what we take from it)

| Source | Finding | Design consequence |
|---|---|---|
| Milgram (1967); [Dodds, Muhamad & Watts, *Science* 2003](https://pdodds.w3.uvm.edu/research/papers/dodds2003b) | Messages reach targets in a median of **5–7 steps**, but chains die fast. In the e-mail experiment, average participation at each link after the first was only about **37%** ([supplement](https://pdodds.w3.uvm.edu/research/papers/years/2003/dodds2003b_supp.pdf)). | **Every extra intermediary costs probability.** Cap at **6 hops** and apply a per-handoff friction factor. |
| Same study | Successful searches relied mostly on **intermediate-to-weak ties**, **not on highly connected hubs**. | Don't prune weak ties. **Price** them. Don't assume "the person with the most connections" is the best broker. |
| [Goel, Muhamad & Watts, WWW 2009](https://5harad.com/papers/social-search.pdf) | Search distance in a social network is **fundamentally different from topological distance**: people drop out based on who they are and how motivated they are. | Shortest-by-hops (plain BFS / Kevin Bacon number) is the **wrong objective**. We need a **weighted, motivation-aware** objective. |
| Granovetter (1973), "The Strength of Weak Ties" | Weak ties bridge otherwise separate clusters. | A weak tie is often the only bridge to the target's world. Keep it searchable and let it compete on probability. |
| Trust propagation (TidalTrust (Golbeck), MoleTrust, EigenTrust, Appleseed) | Infer trust between non-adjacent people by **aggregating over many paths**. | Useful for an overall "how reachable is X" score, but users need an **actionable chain** ("ask Mom"). We use path-based scoring and report the aggregate separately. |
| Most-reliable-path problem (network reliability) | Maximizing a product of probabilities = shortest path on `−log p` (all non-negative), so **Dijkstra / Bellman–Ford apply**. | This is the core algorithmic trick. |
| Widest (bottleneck / maximin) path | Maximizes the weakest link but ignores how many links there are. | Not the objective, but we **show the weakest link** on every route. |
| Yen's k-shortest loopless paths | Gives top-k alternatives. | We use a cheaper, more useful version: **best route per first person you'd ask** (§4). |
| Bidirectional search / cached 2-hop neighborhoods (how large networks compute "degrees") | Meet-in-the-middle cuts work from b⁶ to about 2·b³. | Scale path in §7. |
| [Spanner Graph](https://docs.cloud.google.com/spanner/docs/graph/work-with-paths) (`ANY CHEAPEST`) + [graph algorithms preview](https://cloud.google.com/blog/products/databases/introducing-spanner-graph-algorithms) | Native weighted cheapest-path queries in GQL. | Post-hackathon backend. Our edge cost plugs straight in. |

---

## 2. The model

### 2.1 Ratings are directional
`r(u→v) ∈ {0.5, 1, …, 10}` is **how much u values v**. It's written by u and private to u. Your 10 for Mom and Mom's 10 for you are two different numbers. For non-users we only ever know ratings *into* them.

### 2.2 Hop strength
A route is a chain of favors: **you ask A, A asks B, B asks the target.** At each hop `u → v` (u asks v), two things matter:

- **v's willingness to do u a favor**, which is about **how much v values u**: `r(v→u)`. This weighs more.
- **u's comfort asking, and proof the relationship is real**: `r(u→v)`.

```
s(u→v) = r(u→v)^0.4 · r(v→u)^0.6        if both ratings exist   (weighted geometric mean)
s(u→v) = κ · (whichever rating exists)   if only one exists      (κ = 0.85, an uncertainty discount)
s ← s · 0.8                               if the link is still faint (unapproved)
```

The geometric mean punishes asymmetry. A 10-one-way / 1-the-other-way pair scores 2.5, not 5.5.

### 2.3 Pass-through probability (threshold effect)
People don't help in proportion to tie strength. A 2 almost never goes out of their way, and an 8 almost always does. A logistic curve captures that:

```
p(s) = 1 / (1 + e^(−0.9·(s − 5)))
```

| s | 0.5 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 |
|---|---|---|---|---|---|---|---|---|---|---|---|
| p | 1.7% | 2.7% | 6.3% | 14% | 29% | 50% | 71% | 86% | 94% | 97% | 99% |

### 2.4 Friction per handoff
Each extra intermediary is one more person who has to remember, care and act: `λ = 0.85` per handoff.

### 2.5 Route probability and cost

```
P(route) = Π p(s_i) · λ^(hops − 1)
cost(u→v) = −ln( p(s(u→v)) · λ )        ≥ 0  → shortest-path algorithms apply
P(route) = e^(−Σ cost) / λ
```

---

## 3. Your example, run through the model

Setup: you, Mom and the cousin are Tela users. The target (a celebrity) isn't, so only ratings *into* them are known. Computed with [`reach-calibration.mjs`](reach-calibration.mjs) (run `node docs/reach-calibration.mjs`; these become the golden unit tests in G2):

| Route | Hops (strength) | P(success) |
|---|---|---|
| **You → Mom → Cousin → Target** | 10/10 · 7/7 · 9 (one-sided) | **56%** ✅ best |
| You → Priya (coworker) → her agent friend → Target | 7/6 · 8/8 · 8 | 44% |
| You → Target directly | 3 (one-sided) | 10% |
| …via Mom, but Mom ↔ Cousin is only a 3 | 10/10 · 3/3 · 9 | 9% (the Mom route collapses) |
| You → Cousin → Target | 1/1 · 9 | **2%** ❌ "he won't connect you" |
| You → Cousin, but *he* rates *you* a 7 | 1/7 · 9 | 13% (his view of you matters more than yours of him) |
| A 6-hop chain of all 9s | 9s ×6 | 35% (long chains are penalized but not ruled out) |

This reproduces exactly the intuition in the brief. **A 9-with-the-target person who's a 1-with-you is a bad route, unless someone close to you is close to them.**

---

## 4. The search: reverse hop-limited Bellman–Ford + "best route per first ask"

Instead of k-shortest paths from you, search **backwards from the target once**, then score each of your direct connections as a possible *first ask*:

```ts
const H = 6;                         // six degrees
const ALPHA = 0.4, KAPPA = 0.85, FAINT = 0.8, K = 0.9, S0 = 5, LAMBDA = 0.85;

const pass = (s: number) => 1 / (1 + Math.exp(-K * (s - S0)));

function hopStrength(g: Graph, u: Id, v: Id): number {
  const ruv = g.rating(u, v), rvu = g.rating(v, u);           // undefined if unknown
  let s = ruv != null && rvu != null
    ? ruv ** ALPHA * rvu ** (1 - ALPHA)
    : KAPPA * (ruv ?? rvu)!;
  if (g.isFaint(u, v)) s *= FAINT;
  return s;
}
const hopCost = (g: Graph, u: Id, v: Id) => -Math.log(pass(hopStrength(g, u, v)) * LAMBDA);

/** best[h].get(v) = cheapest v→…→target using ≤ h hops. Intermediaries must be Tela users. */
function towardTarget(g: Graph, target: Id, maxHops: number, exclude: Id) {
  const best = [new Map([[target, { cost: 0, next: null as Id | null }]])];
  for (let h = 1; h <= maxHops; h++) {
    const layer = new Map(best[h - 1]);                         // ≤ h includes ≤ h-1
    for (const [w, { cost }] of best[h - 1]) {
      for (const v of g.neighbors(w)) {                         // anyone linked to w, either direction
        if (v === exclude || !g.isUser(v)) continue;
        const c = cost + hopCost(g, v, w);
        if (c < (layer.get(v)?.cost ?? Infinity)) layer.set(v, { cost: c, next: w });
      }
    }
    best.push(layer);
  }
  return best;
}

function reach(g: Graph, me: Id, target: Id, k = 3) {
  const best = towardTarget(g, target, H - 1, me);
  const routes = [];
  for (const n of g.neighbors(me)) {                            // each possible first ask
    const tail = best[H - 1].get(n);
    if (!tail) continue;
    routes.push({ firstAsk: n, cost: hopCost(g, me, n) + tail.cost, path: rebuild(best, me, n) });
  }
  routes.sort((a, b) => a.cost - b.cost);
  const top = routes.slice(0, k).map(r => ({ ...r, P: Math.exp(-r.cost) / LAMBDA }));
  const overall = 1 - top.reduce((q, r) => q * (1 - r.P), 1);  // approx. chance at least one works
  return { top, direct: routes.find(r => r.firstAsk === target), overall };
}
```

Why this shape:
- **Exact under the 6-hop cap.** Layered Bellman–Ford is the textbook exact method for hop-limited shortest paths. Plain Dijkstra can return a 7-hop path.
- **One search, not k.** A single reverse pass is `O(H·E)`. With a few thousand users and about 100k edges, that's under 1M relaxations, which is milliseconds in a Cloud Function.
- **Diversity for free.** "Best via Mom", "best via Priya" and "best via Sam" start with different people. That's what the user actually decides (*whom do I message first?*), and it's better UX than three near-identical Yen paths.
- **Direct route always shown** as the baseline ("or just message them: 10%").
- `rebuild()` follows the `next` pointers. Positive costs guarantee the best paths have no loops.

---

## 5. Dynamics and modifiers

| # | Dynamic | How it's modeled | Default | Phase |
|---|---|---|---|---|
| 1 | Chain of favors | product of hop probabilities | — | P0 |
| 2 | Threshold effect | logistic `p(s)` | k=0.9, s₀=5 | P0 |
| 3 | Handoff friction | `λ^(hops−1)` | λ=0.85 | P0 |
| 4 | Asymmetry ("he's a 1 with you") | receiver-weighted geometric mean | α=0.4 | P0 |
| 5 | One-sided knowledge | κ discount | κ=0.85 | P0 |
| 6 | Unapproved links | faint multiplier | 0.8 | P0 |
| 7 | Six degrees | hop cap | H=6 | P0 |
| 8 | Only people who can act | intermediaries must be Tela users; non-users can only be the **target** | — | P0 |
| 9 | Purpose fit | multiply `s` by a type affinity: for a *professional* ask, Coworker/Business ×1.1 and Family ×0.95; for a *personal* ask, the reverse | ±10% | P1 |
| 10 | Target receptiveness | `ρ(target)` from attention ratio (how many rate them ÷ how many they rate); celebrities are harder. Same constant for every route to one target, so it **changes the % but not the ranking** | 0.5–1 | P1 |
| 11 | Shared-context cold intro | if you and the target share a place (same conference or employer), offer "cold intro with context" as an extra option | — | P2 |
| 12 | Learning | after an intro attempt the user taps ✅/❌, and we refit k, s₀, λ with logistic regression on hop outcomes | — | Roadmap |
| 13 | Tie decay | stale ties (no interaction or edit in more than a year) lose 0.5 per year until the user re-confirms | — | Roadmap |

---

## 6. What the user sees (privacy-preserving output)

Decision: **values are private to the rater, so other people's hops are shown as bands only.**

- **Hop band:** Strong (p ≥ 85%, s ≥ 7) · Good (50–85%) · Weak (< 50%). For your own first hop, you also see *your* rating, but never the other side's.
- **Route %** rounded to the nearest 5%, plus an "overall reach" %.
- **Weakest link** highlighted ("the Mom → cousin hop carries this route").
- **Intermediaries are named only if** they're Tela users who confirmed the connection to the previous person and haven't turned off "appear in Reach routes". Otherwise they show as "a contact of Mom".
- The route is **highlighted on the map**, with **"Draft my ask"**: an on-device intro message that uses placeholders `[ME] [ASK] [TARGET]`, filled in locally.
- **Probing guard:** raw values can't be recovered from bands and rounded %. Reach queries are rate-limited per user, e.g. 30/hour.

---

## 7. Scaling path (post-hackathon)

1. **Hackathon:** a Cloud Function loads the server-only adjacency collection (`adj/{uid}`) into memory, caches it per instance for 60 s, and runs §4. Fine to about 10k users.
2. **10k–1M users:** precompute each user's **2-hop warm neighborhood** (top N by probability) in a doc. At query time, run the reverse search from the target to depth 3 and intersect (**bidirectional meet-in-the-middle**). Trigger-maintained.
3. **Large scale:** move the graph into **Spanner Graph**. `edge.cost = −ln(p·λ)` makes `ANY CHEAPEST` return the most-likely route natively, and the graph-algorithms preview covers many-to-many paths. Data Connect / Postgres with recursive CTEs is the in-between option if you stay Firebase-native.

---

## 8. Value suggestion (how a new connection gets its number)

1. **Type prior**: Partner 9.5 · Parent/Child 9 · Sibling 8 · Grandparent 8 · Close friend 8 · Business partner 6.5 · Mentor 6.5 · Friend 6 · Extended family 5 · Client 5 · Coworker 4.5 · Classmate 4 · Neighbor 3.5 · Acquaintance 2.5 · LinkedIn import 0.5 (fixed).
2. **On-device adjustment.** Gemini Nano reads the private description and traits and returns JSON `{ "delta": -3..+3, "reason": "…" }` (e.g. "haven't spoken since 2019" → −2).
3. Clamp to [1, 10], round to 0.5, and **show the suggestion with its reason**. The user confirms with a slider.
4. If on-device AI is unavailable, the cloud gets the type plus *pseudonymized* traits (no names, contacts or DOB).

---

## 9. Tests (golden scenarios, Vitest)

- Every row of the §3 table returns the same ranking, with percentages within ±1%.
- The hop cap holds: a 7-hop chain is never returned.
- Intermediaries are always users, and `me` never appears mid-path.
- A faint link ranks below the same link once confirmed.
- Asymmetry: `(1,7)` beats `(7,1)` as a hop because the receiver's view weighs more.
- Performance: 5k nodes / 100k edges in < 200 ms in Node 22.
