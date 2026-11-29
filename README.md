# SponsorOS: Sponsorship Growth Center for CampusFest

**RISA Labs · Growth APM assignment · Challenge B (Sponsorship Growth)**
Keshav Samdani · Dual Degree (EE), IIT Bombay

> **Live app:** https://sponsoros-eight.vercel.app &nbsp;·&nbsp; **Code:** https://github.com/keshav-samdani/sponsoros &nbsp;·&nbsp; **Strategy deck:** `Keshav_RISA_Growth_APM_Strategy.pdf` (3 slides)
>
> The AI copilot works on the live link with no setup (the Gemini key is kept server-side).

SponsorOS is the command center I'd want if I owned the sponsorship number for a college festival. It has four parts:

1. **Measure:** the brand-level funnel, campaign scorecard, targets vs actuals, pipeline, forecast, and cash collected.
2. **Diagnose:** auto-flags (effort mismatch, stalled deals, missed pace), warm vs cold comparison, and as-of snapshots.
3. **Decide and execute:** scale/change/stop recommendations, a decision log, a task board, inline edits to opportunities, qualification and campaigns, and a receivables ledger.
4. **Growth Copilot:** an embedded AI analyst. It answers **only through tools that run on the app's live data**, shows every tool call, separates evidence from assumptions, says when the data can't answer, and drafts tasks or changes that only happen after you click **Confirm**.

---

## 1. Why sponsorship, and why Mumbai

**Why Challenge B.** Sponsorship cash is the constraint that sets how big everything else in a fest can be. It's also a B2B sales funnel, which is the kind of problem I worked on during my fintech PM internship. There's a personal reason too. I grew up running my father's kirana store in the school holidays, and the main thing it taught me about selling is that the customer who already trusts you is the cheapest sale you'll ever make. The 2025 data turned out to say exactly that.

**Why Mumbai** (assumed city for the 2027 plan):
- **The buyers are here.** Mumbai has long been the headquarters town of Indian advertising. Ogilvy, Leo Burnett, DDB Mudra and MullenLowe are all Mumbai-HQ, and so are many FMCG and BFSI marketers. ([exchange4media](https://www.exchange4media.com/advertising-news/is-the-mumbai-centric-agency-model-finally-breaking-158057.html), [IMARC](https://www.imarcgroup.com/top-indian-advertising-players))
- **The audience is here.** The University of Mumbai alone has 700+ affiliated colleges and ~5.5 lakh+ students. ([Wikipedia](https://en.wikipedia.org/wiki/University_of_Mumbai), [Britannica](https://www.britannica.com/topic/University-of-Mumbai))
- **The market is proven.** IIT Bombay's Techfest ran on a ₹2 Cr budget with Reliance Jio as title sponsor ([Business Standard](https://www.business-standard.com/article/current-affairs/iit-bombay-s-techfest-to-kick-off-tomorrow-115010100476_1.html)). Mood Indigo has drawn ₹1 Cr+ in corporate sponsorship from 50+ corporates ([DNA](https://dnaindia.com/mumbai/report-brands-rule-at-iit-bombay-fest-1140945), [DNA](https://www.dnaindia.com/mumbai/report-corporates-get-into-the-mood-i-1141506)). For comparison, IIM-B's Unmaad raised ₹80L ([India Today](https://www.pressreader.com/india/india-today/20140331/281522224038271)).
- I'm on campus at IIT Bombay and know this ecosystem first-hand.

---

## 2. What the 2025 data says (sourced facts)

All numbers come from `Sponsor_Dataset.xlsx`, processed by the same engine the app uses. The snapshot is 20 Apr 2025 (end of day IST) unless stated otherwise.

| Metric | Value |
|---|---|
| Brands researched / contacts | 180 / 270 |
| Duplicate rows removed (import retries) | 3 interactions, 1 qualification version, 2 opportunity versions |
| Confirmed partnerships (latest stage = `partner_confirmed`) | **24** vs revised goal **28** (85.7%). One more deal (Cobalt Learning) was confirmed, then withdrawn. |
| Confirmed value | **₹22.4L** = ₹20.0L cash + ₹2.4L in-kind (4 deals) |
| Qualified brands (latest status) | **60** vs goal 55 (109%) |
| Avg / median / max confirmed deal | ₹93k / ₹92.5k / ₹2L |
| Opportunity created → confirmed | ~10 days (median) |
| Open opportunities at 20 Apr | 26, ₹14.4L proposed. The event was over, so these are effectively dead. |

**The key finding: warm channels won, cold channels didn't.**

| Campaign | Channel | Touches | Brands reached | Meetings | Opps | Confirmed | Value |
|---|---|---:|---:|---:|---:|---:|---:|
| Warm Partner Introductions | introduction | 9 | 8 | 8 | 9 | **8** | ₹7.85L |
| Creator Network Referrals | introduction | 21 | 19 | 15 | 9 | **9** | ₹7.85L |
| Partner Interest Form | web_inbound | 18 | 17 | 13 | 7 | **7** | ₹6.70L |
| Brand Discovery Email | email | 224 | 91 | 7 | 11 | 0 | ₹0 |
| Brand Leader LinkedIn | linkedin | 54 | 37 | 10 | 12 | 0 | ₹0 |
| Past Conversation Revival | email | 44 | 20 | 7 | 10 | 0 | ₹0 |

- Warm channels: 24 of 25 opportunities confirmed. Cold channels: 0 of 33.
- **87% of outreach touches (322 of 370) went to the cold channels.**
- **Backtest:** my stop rule (≥5 opportunities and 0 wins) would have flagged email, LinkedIn and revival by **23 Feb 2025**. About 195 cold touches came after that date.
- From the companion attendee dataset: **2,050 unique, verified external visitors** in 2025. That's the audience proof for renewals.

---

## 3. The 2027 plan model (my assumptions)

**Setup:** CampusFest Mumbai 2027, festival 13–14 Feb 2027, 10-week sponsorship sprint (1 Dec → 5 Feb), the same 3 sponsor owners as 2025.
**Goal metric:** sponsorship **cash collected before the festival**, not logos signed and not "confirmed value".

### Funnel per source (base case)

`signed = prospects × conv% × proposal% × sign%` → `confirmed ₹ = signed × avg deal` → `cash = confirmed × collect%`

| Source | Prospects | Conv. | Prop. | Sign | Signed | Avg deal | Confirmed | Collect | **Cash** | Why this rate (2025 evidence) |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|---|
| Renew 2025 partners + tier upsell | 24 | 83% | 85% | 77% | 13.0 | ₹1.25L | ₹16.3L | 90% | **₹14.7L** | 24 partners exist. 54% prospect→signed renewal assumed. +35% deal size from tiers. |
| Warm referral engine | 35 | 86% | 73% | 64% | 14.1 | ₹1.4L | ₹19.7L | 85% | **₹16.7L** | 2025: 8 of 8 intro'd brands confirmed. I plan 40% (heavy haircut for scale). |
| Creator & community referrals | 30 | 80% | 67% | 75% | 12.1 | ₹85k | ₹10.3L | 85% | **₹8.7L** | 2025: 19 brands → 15 meetings → 9 confirmed (47%). Plan 40%. |
| Self-serve page + pay-to-book | 30 | 77% | 61% | 79% | 11.1 | ₹80k | ₹8.9L | 85% | **₹7.6L** | 2025: 17 brands → 13 meetings → 7 confirmed (41%). Plan 37%. |
| Anchor / title sprint | 15 | 53% | 50% | 25% | 1.0 | ₹12L | ₹11.9L | 75% | **₹8.9L** | No precedent, so 1 deal in base. Benchmarks: Techfest, Mood Indigo. |
| Cold outbound (capped test) | 80 | 15% | 42% | 20% | 1.0 | ₹70k | ₹0.7L | 85% | ₹0.6L | 2025: 141 brands, 33 opps, 0 confirmed. |
| **Base total** | **214** | | | | **52.3** | ₹1.3L | **₹67.8L** | 84% | **₹57.2L** | |

**Worked example (renewals):** 24 × 0.83 = 19.9 conversations → × 0.85 = 16.9 proposals → × 0.77 = 13.0 signed → × ₹1.25L = ₹16.3L confirmed → × 0.90 = **₹14.7L cash**.

### Scenarios and sensitivity

| Scenario | Cash before fest | Confirmed | Deals |
|---|---:|---:|---:|
| **Base** | **₹57.2L** | ₹67.8L | 52 |
| **Stretch** (50 intros, 40 creator referrals, 45 inbound, 2 anchors, higher renewal) | **₹92.1L** | ₹1.10 Cr | 72 |
| No anchor deal | ₹48.3L | ₹55.8L | 51 |
| No upsell (₹93k avg, as in 2025) | ₹50.1L | ₹59.6L | 52 |
| Warm sign-rates halved | ₹40.7L | ₹48.3L | 34 |
| **Floor:** no anchor + no upsell | **₹41.2L** | ₹47.7L | 51 |

Even the floor is about 2× 2025's ₹20L confirmed cash. That's why I'm comfortable calling ₹57L realistic.

### Constraints I checked
- **People:** 117 conversations ÷ 3 owners ÷ 10 weeks ≈ **3.9 meetings/owner/week**. 2025 ran 60 meetings in total.
- **Inventory** (the binding constraint for the stretch case):

| Tier | Slots | Price | Face value |
|---|---:|---:|---:|
| Title partner | 1 | ₹20L | ₹20L |
| Associate partner | 3 | ₹8L | ₹24L |
| Category partner | 12 | ₹2.5L | ₹30L |
| Zone / event partner | 25 | ₹1L | ₹25L |
| Stall & sampling | 40 | ₹50k | ₹20L |
| **Total** | **81** | | **₹1.19 Cr** |

  The base case sells 57% of face value. The stretch case sells 92%, so beyond ~₹1.1 Cr confirmed I'd need new inventory, not more selling.
- **Time:** with a ~10-day close and a 50% advance at signing, the last signing that still collects in full before the fest is about 30 Jan.
- **Budget:** ~₹1.75L total (₹15k + ₹40k + ₹60k + ₹25k + ₹30k + ₹5k test). Money isn't the constraint; owner-weeks are.

### Sponsor selection criteria
I score each prospect 0–3 on five criteria and pursue only scores of **≥ 9/15**:
1. A warm path exists (intro, past partner, creator).
2. 18–24 audience fit and Mumbai presence.
3. Budget signal (recent campaign, funding, Q4 FY spend).
4. Activation fit (sampling, sign-ups, hiring).
5. Can pay a 50% advance within 7 days.

Target segments: youth consumer brands (D2C personal care, F&B, mobility, edtech; 2025's largest deal was a personal-care brand at ₹2L), Mumbai-HQ BFSI/fintech (first-account sign-ups), and employer brands. Jan–Mar is Q4 of India's financial year, when unspent marketing budget tends to get used. That's a hypothesis I'd test, not a fact.

---

## 4. Prioritization framework (slide 2)

**Score = Base cash (₹L) × Confidence ÷ Effort (owner-weeks)**

Confidence reflects how directly 2025 data supports the rate: 0.8 = observed directly, 0.6–0.7 = same channel with a new mechanic, 0.35 = no precedent.

| Rank | Idea | Base cash | Conf. | Effort | Score | Budget | Timeline |
|---|---|---:|---:|---:|---:|---:|---|
| 1 | Renewal-first + tiered upsell | ₹14.7L | 0.80 | 3 | **3.9** | ₹15k | W1–W4 |
| 2 | Warm referral engine | ₹16.7L | 0.70 | 8 | **1.5** | ₹40k | W1–W8 |
| 3 | Creator & community referrals (fee paid on cash collected) | ₹8.7L | 0.65 | 4 | **1.4** | ₹60k | W2–W8 |
| 4 | Self-serve partner page + pay-to-book | ₹7.6L | 0.60 | 4 | **1.1** | ₹25k | W1 build, W2–W9 |
| 5 | Anchor / title sprint (option bet) | ₹8.9L | 0.35 | 6 | **0.5** | ₹30k | W1–W7, gate W5 |
| ✗ | Cold email at 2025 volume | ~₹0.6L | 0.15 | 5 | 0.02 | | Capped test only |
| ✗ | Past-conversation revival | ₹0 | | | | | Killed (0 of 10) |
| ✗ | Paid ads for sponsor leads | n/a | | | | | Rejected: no evidence, real cost |
| ~ | In-kind / barter | | | | | | Only if it removes a cost line |

**Dependencies:** #1 feeds #2, because renewed partners become referrers. The #1 impact report is reused by #4 and #5.
**Overlap:** a brand can arrive by two routes. I dedupe by brand ID and credit the first touch, which is the same rule the dataset uses for an opportunity's `originating_campaign_name`.

---

## 5. Experiment design (slide 3)

The full scale / change / stop thresholds per idea are on slide 3. The portfolio-level rules are:
- Confirmed ₹ and cash ₹ vs weekly pace: **<80% of pace two weeks running** → move owners to the best-converting live channel.
- Collections: an advance within 7 days for ≥80% of deals. Anything 7+ days overdue gets a chase task.
- Any deal 14+ days in one stage → close or kill at the Monday review.
- Hard reallocation gates at W3 and W5.

In the app, these thresholds are coded into the **Recommendation** column of the campaign scorecard (`recommend()` in `src/ui.js`) and the **flags** in `Engine.diagnostics()`.

---

## 6. The product

### Pages
| Page | What it does |
|---|---|
| **Overview** | KPI tiles tagged *source* / *simulated*, confirmations vs goal pace, auto-flags with **+ Task** and **Ask copilot**, brand funnel, warm vs cold, confirmed vs collected ₹ |
| **Campaigns** | Scorecard (touches → replies → meetings → qualified → opps → confirmed, win rate, ₹/win on assumed budget), rule-based recommendation, editable status and budget, per-campaign funnel and weekly activity, decision log |
| **Pipeline** | All opportunities with filters, **inline stage and value edits** (appended as new history versions), days-in-stage, win probability, forecast logic |
| **Brands** | Search and filter by qualification. The drawer shows contacts, a full timeline, qualification changes, activity logging and task creation |
| **Execution** | Kanban task board (create / edit / status / delete, owners, due dates, overdue highlighting), decision log, audit log of every change by user or copilot |
| **Cash & collections** | Confirmed vs collected ₹, receivables by deal, record payments, one-click chase tasks |
| **Plan 2027** | The model above, every cell editable, base vs stretch, pacing curve, inventory headroom |
| **Data & settings** | Import a modified `.xlsx` (same workbook format) or JSON, export, reset, add target versions, connect the AI model, list of what the data can't answer |

The **"Snapshot as of"** date control in the header re-computes everything as of the end of that day (IST), with no later outcome leaking into an earlier snapshot.

### Data rules (taken from the dataset's Read me)
- Dedupe by stable ID (`interaction_id`, `history_id`, `opportunity_id`, …).
- History tables are full-state versions. I take the latest version with `effective_at ≤ cutoff` and never sum versions.
- **Funnel unit = distinct brands.** Reached = `outreach_sent` / `introduction_received` / `web_inbound`. Responded = reply with outcome positive or neutral. Met = `meeting_held`. Qualified = latest qualification status. Proposal = opportunity ever reached `proposal_sent` by the cutoff. Confirmed = latest stage `partner_confirmed`.
- **Attribution:** interaction-based steps use the interaction's campaign, so a brand touched by two campaigns counts in both. Opportunities use the originating campaign (source of record).
- "Confirmed value" is reported, **not** bank receipt. In-kind is never counted as cash.
- **Forecast:** empirical win rate of opportunities already closed by the cutoff that reached the same stage, split warm vs cold. It falls back to the overall rate if the sample is under 5. Once the event has started, open deals are excluded.
- **Edits** (stage change, qualification, targets) are appended as new versions stamped at the selected date (12:00), or one minute after the latest existing version, so all snapshots stay consistent.

### Sourced vs simulated vs assumed
| Layer | Tag | Where |
|---|---|---|
| Everything in the workbook | `source` | `src/source_data.json` (exported unchanged from the xlsx, duplicates kept so the engine's dedupe is exercised) |
| **Collections ledger:** 50% advance 2–13 days after signing, 50% balance due T-7, ~25% of balances arriving late | `simulated` | `simulateCollections()` in `src/store.js`, deterministic |
| Campaign budgets (₹5k–₹30k) | `assumed` | Campaigns page, editable |
| Seeded tasks (6) | `seeded` | Execution page |
| 2027 plan model | `assumed` | Plan page, editable |

The copilot is told to label the simulated and assumed fields every time it uses them.

### Growth Copilot: how it works
- **Model:** Google Gemini (free tier) through function calling: `gemini-flash-lite-latest` by default, with automatic retry and fallback to `gemini-flash-latest` when Google is busy. It also works with any OpenAI-compatible endpoint (OpenAI, Groq, OpenRouter).
- **No hardcoded answers.** The system prompt holds only rules plus the current as-of date and campaign IDs. Every number comes from one of **14 read tools** that call the same `Engine` functions as the dashboard, so a data change shows up in the next answer:
  `get_overview, get_funnel, get_campaign_metrics, get_diagnostics, get_forecast, get_breakdown, get_timeseries, get_brand, get_opportunity, query_data (generic filter / group / aggregate over any table), list_tasks, get_plan_model, get_data_dictionary, calculate (exact arithmetic)`
- **Execution with confirmation:** 5 write tools (`create_task, update_task, update_opportunity, update_campaign, log_decision`) only *propose* an action. The UI shows a card, nothing changes until **Confirm**, and the model is then told what actually happened.
- **Honesty about uncertainty:** `get_data_dictionary` returns `NOT_IN_SOURCE_DATA` (no bank receipts, no spend, no loss reasons, no causal uplift, nothing outside 2025). The model checks it before answering and says what data *would* be needed. Tool results flag thin samples.
- **Transparency:** every tool call appears as a chip you can click to see the raw JSON.
- **Security:** on Vercel the key stays server-side in `/api/chat`. Locally you can paste a key; it's stored only in your browser.

### Demo workflow (what I'd click through for a reviewer)
1. *"Why did we miss the confirmed-partnership goal?"* → overview + diagnostics + scorecard: 24 vs 28, cold channels 0 of 33, 87% of touches.
2. Follow-up: *"Which of those campaigns should we stop, and what would that free up?"*
3. *"Create a task to move Kabir's revival time to warm intros."* → confirmation card → **Confirm** → the task appears on the Execution board, tagged `copilot`.
4. *"Why did we lose Daybreak Collective?"* → the copilot shows the timeline but says **the data has no loss-reason field**, so it can't say why.
5. Change the data: in **Pipeline**, set Evergreen Living (a cold LinkedIn/revival deal in negotiation) to *Confirmed*. Then ask *"How many confirmed partnerships do we have now, and from which channel type?"* → 25, with 1 now from cold.
6. Move the snapshot to 15 Mar and ask *"Were we on pace on this date?"* → it answers as of 15 Mar (17 confirmed vs the newly revised goal of 28).

---

## 7. Setup

**Option A: deploy (recommended, ~5 minutes, free)**
1. Get a free Gemini API key at <https://aistudio.google.com/apikey>.
2. Push this folder to GitHub, then import it at <https://vercel.com/new>. Build settings come from `vercel.json` (`npm run build`, output `public/`).
3. In Vercel → Project → Settings → Environment Variables, add `GEMINI_API_KEY`. Optionally add `GEMINI_MODEL` (default `gemini-flash-lite-latest`, with automatic fallback to `gemini-flash-latest`). Then redeploy.
4. Open the URL. The copilot's dot turns green ("Gemini · server").

**Option B: run locally**
```bash
npm install
npm run build          # → public/index.html (single self-contained file)
npm test               # engine + copilot loop tests
open public/index.html # then Data & settings → paste a Gemini key
```
`public/index.html` works straight from disk with no server and no CDN. With Vercel's CLI, `vercel dev` also serves `/api/chat` locally.

**Re-exporting the source data** (only if the workbook changes):
`python3 scripts/export_data.py Sponsor_Dataset.xlsx src/source_data.json`, or just use **Data & settings → Import .xlsx** in the app.

### Project structure
```
src/engine.js        analytics engine (pure functions; dashboard and copilot share it)
src/store.js         state, localStorage persistence, all mutations, simulated ledger, plan defaults
src/copilot.js       tools, system prompt, Gemini/OpenAI adapters, confirm-before-write loop
src/ui.js            views, SVG charts, events
src/styles.css       styles
src/source_data.json the workbook, exported unchanged
api/chat.js          Vercel function that keeps the Gemini key server-side
scripts/             build + xlsx export
test/                engine and copilot tests (node)
```

---

## 8. Testing

- `test/engine.test.js` checks the engine against numbers I computed independently in pandas: 24 confirmed, ₹22.4L (₹20L cash), 60 qualified, the revised goal of 28 taking effect on 15 Mar, 26 open opportunities / ₹14.4L, 224 email touches, and snapshot correctness (only 2 confirmations by 15 Feb, under the launch goal of 20).
- `test/copilot.test.js` runs the full copilot loop against a scripted model that uses Gemini's wire format. It checks that tools run on live state, writes stay pending until confirmed, confirmation notes reach the model, thought signatures are replayed, edited data shows up in tool results, unknown entities return errors rather than guesses, and OpenAI tool-call IDs pair correctly.
- Browser checks in headless Chrome: every page renders without console errors, inline edits update the KPIs, the as-of date persists across a reload, and the copilot UI goes question → tool chips → proposal card → confirm → task on the board.

---

## 9. Tools used
- **Code:** vanilla JavaScript, HTML/CSS, hand-rolled SVG charts (no framework, no CDN, so it works offline). [SheetJS `xlsx` 0.18.5](https://www.npmjs.com/package/xlsx) (Apache-2.0) is bundled for in-browser xlsx import.
- **Data prep and checks:** Python + pandas (export script, independent verification of the metrics).
- **AI model in the product:** Google Gemini API, free tier (Google AI Studio key).
- **Hosting:** Vercel (Hobby, free), with a serverless function for the API proxy.
- **Dev assistance:** I used Claude (Anthropic) as a pair-programmer and drafting aid. All metrics are verified against the raw data by the tests above, and the strategy calls (channel bets, thresholds, Mumbai) are mine.
- **Deck:** HTML → PDF via headless Chrome.
- **Reused vs written:** only SheetJS is third-party. The chart colours follow a published, colour-blind-validated categorical palette. Everything else is written for this project.

---

## 10. Known limitations (and what I'd do next)
- **Persistence is per browser** (localStorage), with export/import and a full audit log. For a real team I'd move `Store` to Supabase. The mutations are already centralized in one file, so that's a contained change.
- **No real cash data.** Collections are simulated and clearly labelled. Payments recorded in the app replace the simulation for that deal.
- **Small samples.** Warm channels went 24/25 on 25 opportunities, and cold forecast probabilities are 0% from 33 opportunities. The copilot and the forecast flag this, and I planned well below the observed rates.
- **Attribution is observational.** Activations are associations, not proven uplift, and I don't claim causality anywhere.
- **The copilot depends on an external model.** Without a key or server variable it explains how to connect instead of answering. The free tier has rate limits, so a burst of questions can be throttled.
- **Single user, no auth.** Roles and permissions would come with Supabase.
- **The 2027 plan is a model, not a forecast from data.** Every rate traces to a 2025 number or is marked as having no precedent.
