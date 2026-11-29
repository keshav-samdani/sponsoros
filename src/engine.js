/* =====================================================================
   SponsorOS analytics engine
   Pure functions over the app state. Used by the dashboard AND by the
   copilot's tools, so both always see the same numbers.
   Conventions (from the dataset's Read me):
   - All timestamps are IST, stored as 'YYYY-MM-DDTHH:MM:SS' strings.
   - A selected date means END of that day IST  -> cutoff 'YYYY-MM-DDT23:59:59'.
   - Identical source IDs are import retries -> dedupe by stable ID.
   - Histories are full-state versions -> take latest version <= cutoff.
   - No later outcome may leak into an earlier snapshot.
   ===================================================================== */
(function (root) {
  'use strict';

  const ROOT_TOUCH = ['outreach_sent', 'introduction_received', 'web_inbound'];
  const STAGES = ['prospecting', 'contacted', 'proposal_sent', 'negotiating', 'partner_confirmed', 'lost', 'withdrawn'];
  const OPEN_STAGES = ['prospecting', 'contacted', 'proposal_sent', 'negotiating'];
  const STAGE_RANK = { prospecting: 0, contacted: 1, proposal_sent: 2, negotiating: 3, partner_confirmed: 4 };
  const WARM_CHANNELS = ['introduction', 'web_inbound'];

  const cutoffOf = (d) => (d && d.length === 10 ? d + 'T23:59:59' : d);
  const dayOf = (ts) => (ts ? String(ts).slice(0, 10) : null);
  const sum = (a, f) => a.reduce((s, x) => s + (Number(f ? f(x) : x) || 0), 0);
  const pct = (n, d) => (d ? n / d : null);
  const round = (x, p = 1) => (x == null || !isFinite(x) ? null : Math.round(x * 10 ** p) / 10 ** p);
  const uniq = (a) => Array.from(new Set(a));

  function dedupe(rows, key) {
    const seen = new Set(); const out = [];
    for (const r of rows || []) { const k = r[key]; if (k == null) { out.push(r); continue; } if (seen.has(k)) continue; seen.add(k); out.push(r); }
    return out;
  }
  function latestBy(rows, key, cutoff, tsField = 'effective_at') {
    const m = new Map();
    for (const r of rows) {
      if (cutoff && r[tsField] > cutoff) continue;
      const p = m.get(r[key]);
      if (!p || r[tsField] > p[tsField] || (r[tsField] === p[tsField] && String(r.history_id) > String(p.history_id))) m.set(r[key], r);
    }
    return m;
  }

  /* ---------- clean view of the source (dedupe once per state change) ---------- */
  function clean(state) {
    const s = state.src;
    const dupCounts = {
      interactions: (s.interactions || []).length - dedupe(s.interactions, 'interaction_id').length,
      qualification: (s.qualification || []).length - dedupe(s.qualification, 'history_id').length,
      oppHistory: (s.oppHistory || []).length - dedupe(s.oppHistory, 'history_id').length,
    };
    return {
      event: (s.event || [])[0] || {},
      targets: (s.targets || []).slice().sort((a, b) => (a.effective_at < b.effective_at ? -1 : 1)),
      brands: dedupe(s.brands, 'brand_id'),
      contacts: dedupe(s.contacts, 'contact_id'),
      campaigns: dedupe(s.campaigns, 'sponsor_campaign_id'),
      interactions: dedupe(s.interactions, 'interaction_id'),
      qualification: dedupe(s.qualification, 'history_id'),
      opportunities: dedupe(s.opportunities, 'opportunity_id'),
      oppHistory: dedupe(s.oppHistory, 'history_id'),
      activations: dedupe(s.activations, 'activation_id'),
      dupCounts,
    };
  }

  /* ---------- snapshot at a cutoff ---------- */
  function snapshot(state, asOf) {
    const C = clean(state);
    const cut = cutoffOf(asOf || dayOf(C.event.history_end));
    const brands = C.brands.filter((b) => !b.created_at || b.created_at <= cut);
    const brandIdx = new Map(brands.map((b) => [b.brand_id, b]));
    const contacts = C.contacts.filter((c) => !c.created_at || c.created_at <= cut);
    const inter = C.interactions.filter((i) => i.occurred_at <= cut);
    const qualLatest = latestBy(C.qualification, 'brand_id', cut);
    const opps = C.opportunities.filter((o) => !o.created_at || o.created_at <= cut);
    const oppLatest = latestBy(C.oppHistory, 'opportunity_id', cut);
    const hist = C.oppHistory.filter((h) => h.effective_at <= cut);
    // highest stage ever reached (<= cutoff) per opportunity
    const maxRank = new Map();
    for (const h of hist) { const r = STAGE_RANK[h.stage]; if (r == null) continue; if (!maxRank.has(h.opportunity_id) || r > maxRank.get(h.opportunity_id)) maxRank.set(h.opportunity_id, r); }
    const target = C.targets.filter((t) => t.effective_at <= cut).slice(-1)[0] || null;
    const campIdx = new Map(C.campaigns.map((c) => [c.sponsor_campaign_id, c]));
    const oppRows = opps.map((o) => {
      const v = oppLatest.get(o.opportunity_id) || {};
      const b = brandIdx.get(o.brand_id) || C.brands.find((x) => x.brand_id === o.brand_id) || {};
      const camp = campIdx.get(o.sponsor_campaign_id) || {};
      return {
        opportunity_id: o.opportunity_id, opportunity_name: o.opportunity_name, brand_id: o.brand_id, brand_name: o.brand_name,
        industry: b.industry || null, campaign_id: o.sponsor_campaign_id, campaign_name: o.originating_campaign_name,
        channel: camp.channel || null, support_type: o.support_type, created_at: o.created_at, primary_contact_name: o.primary_contact_name,
        stage: v.stage || 'prospecting', proposed_value_inr: Number(v.proposed_value_inr) || 0, confirmed_value_inr: Number(v.confirmed_value_inr) || 0,
        owner_name: v.owner_name || null, stage_since: v.effective_at || o.created_at,
        max_stage_reached: (() => { const r = maxRank.get(o.opportunity_id); return r == null ? null : Object.keys(STAGE_RANK).find((k) => STAGE_RANK[k] === r); })(),
        days_in_stage: v.effective_at ? Math.floor((Date.parse(cut) - Date.parse(v.effective_at)) / 86400000) : null,
      };
    });
    return { C, cut, asOf: dayOf(cut), brands, brandIdx, contacts, inter, qualLatest, opps: oppRows, oppLatest, hist, maxRank, target, campIdx };
  }

  /* ---------- simulated / plan layers (clearly flagged) ---------- */
  function collectionsFor(state, S) {
    const rows = (state.ext.collections || []).filter((p) => p.paid_at <= S.cut);
    const byOpp = new Map();
    for (const p of rows) byOpp.set(p.opportunity_id, (byOpp.get(p.opportunity_id) || 0) + Number(p.amount_inr || 0));
    return { rows, byOpp };
  }

  /* ---------- headline KPIs ---------- */
  function overview(state, asOf) {
    const S = snapshot(state, asOf);
    const confirmed = S.opps.filter((o) => o.stage === 'partner_confirmed');
    const confirmedCash = confirmed.filter((o) => o.support_type === 'cash');
    const open = S.opps.filter((o) => OPEN_STAGES.includes(o.stage));
    const qualified = [...S.qualLatest.values()].filter((q) => q.qualification_status === 'qualified' && S.brandIdx.has(q.brand_id));
    const col = collectionsFor(state, S);
    const eventStart = S.C.event.event_starts_at;
    const collectedBeforeFest = sum(col.rows.filter((p) => p.paid_at < eventStart && S.opps.some((o) => o.opportunity_id === p.opportunity_id && o.stage === 'partner_confirmed')), (p) => p.amount_inr);
    const fc = forecast(state, asOf, S);
    const t = S.target || {};
    return {
      as_of: S.asOf, event: S.C.event.event_name, event_starts_at: eventStart,
      days_to_event: Math.ceil((Date.parse(eventStart) - Date.parse(S.cut)) / 86400000),
      target_version: t.target_version || null,
      confirmed_partnerships: confirmed.length, confirmed_partnerships_goal: t.confirmed_partnerships_goal ?? null,
      confirmed_goal_attainment_pct: round(pct(confirmed.length, t.confirmed_partnerships_goal) * 100),
      qualified_brands: qualified.length, qualified_brands_goal: t.qualified_brands_goal ?? null,
      qualified_goal_attainment_pct: round(pct(qualified.length, t.qualified_brands_goal) * 100),
      confirmed_value_inr: sum(confirmed, (o) => o.confirmed_value_inr),
      confirmed_cash_value_inr: sum(confirmedCash, (o) => o.confirmed_value_inr),
      confirmed_in_kind_value_inr: sum(confirmed.filter((o) => o.support_type !== 'cash'), (o) => o.confirmed_value_inr),
      cash_collected_inr_SIMULATED: sum(col.rows.filter((p) => S.opps.some((o) => o.opportunity_id === p.opportunity_id && o.stage === 'partner_confirmed')), (p) => p.amount_inr),
      cash_collected_before_event_inr_SIMULATED: collectedBeforeFest,
      open_opportunities: open.length, open_pipeline_proposed_inr: sum(open, (o) => o.proposed_value_inr),
      weighted_open_pipeline_inr: fc.weighted_open_inr,
      avg_confirmed_deal_inr: confirmed.length ? Math.round(sum(confirmed, (o) => o.confirmed_value_inr) / confirmed.length) : null,
      brands_in_research: S.brands.length, lost: S.opps.filter((o) => o.stage === 'lost').length, withdrawn: S.opps.filter((o) => o.stage === 'withdrawn').length,
      notes: ['confirmed_value_inr is the reported partnership value, NOT bank receipt.', 'cash_collected_* fields come from the SIMULATED collections ledger (not in source data).'],
    };
  }

  /* ---------- brand-level funnel ---------- */
  function funnel(state, asOf, campaignId) {
    const S = snapshot(state, asOf);
    let inter = S.inter;
    if (campaignId) inter = inter.filter((i) => i.sponsor_campaign_id === campaignId);
    const set = (pred) => new Set(inter.filter(pred).map((i) => i.brand_id));
    const reached = set((i) => ROOT_TOUCH.includes(i.event_type));
    const responded = set((i) => i.event_type === 'replied' && ['positive', 'neutral'].includes(i.outcome));
    const positive = set((i) => i.event_type === 'replied' && i.outcome === 'positive');
    const met = set((i) => i.event_type === 'meeting_held');
    let qualified = [...S.qualLatest.values()].filter((q) => q.qualification_status === 'qualified');
    if (campaignId) qualified = qualified.filter((q) => q.sponsor_campaign_id === campaignId);
    let opps = S.opps; if (campaignId) opps = opps.filter((o) => o.campaign_id === campaignId);
    const oppBrands = new Set(opps.map((o) => o.brand_id));
    const proposalBrands = new Set(opps.filter((o) => o.max_stage_reached && STAGE_RANK[o.max_stage_reached] >= 2).map((o) => o.brand_id));
    const wonOpps = opps.filter((o) => o.stage === 'partner_confirmed');
    const steps = [
      { stage: 'Brands researched', brands: campaignId ? null : S.brands.length },
      { stage: 'Reached (outreach / intro / inbound)', brands: reached.size },
      { stage: 'Responded (positive or neutral reply)', brands: responded.size },
      { stage: 'Discovery meeting held', brands: met.size },
      { stage: 'Qualified (latest status)', brands: qualified.length },
      { stage: 'Opportunity created', brands: oppBrands.size },
      { stage: 'Proposal sent (ever)', brands: proposalBrands.size },
      { stage: 'Partner confirmed (latest)', brands: new Set(wonOpps.map((o) => o.brand_id)).size },
    ];
    for (let k = 1; k < steps.length; k++) { const prev = steps[k - 1].brands ?? steps[k].brands; steps[k].conv_from_prev_pct = round(pct(steps[k].brands, prev) * 100); }
    return { as_of: S.asOf, campaign_id: campaignId || 'ALL', unit: 'distinct brands', steps, positive_reply_brands: positive.size,
      confirmed_value_inr: sum(wonOpps, (o) => o.confirmed_value_inr),
      definitions: 'Reached/Responded/Met use interactions attributed to the campaign (a brand touched by 2 campaigns counts in both). Qualified uses the qualification record source campaign. Opportunities use originating campaign (source of record).' };
  }

  /* ---------- campaign scorecard ---------- */
  function campaignMetrics(state, asOf) {
    const S = snapshot(state, asOf);
    const ops = state.ext.campaignOps || {};
    const qualAll = [...S.qualLatest.values()];
    return S.C.campaigns.map((c) => {
      const id = c.sponsor_campaign_id;
      const I = S.inter.filter((i) => i.sponsor_campaign_id === id);
      const roots = I.filter((i) => ROOT_TOUCH.includes(i.event_type));
      const replies = I.filter((i) => i.event_type === 'replied');
      const pos = replies.filter((i) => i.outcome === 'positive');
      const meetings = I.filter((i) => i.event_type === 'meeting_held');
      const optouts = I.filter((i) => i.event_type === 'opt_out');
      const opps = S.opps.filter((o) => o.campaign_id === id);
      const won = opps.filter((o) => o.stage === 'partner_confirmed');
      const closedLost = opps.filter((o) => ['lost', 'withdrawn'].includes(o.stage));
      const open = opps.filter((o) => OPEN_STAGES.includes(o.stage));
      const op = ops[id] || {};
      const wonVal = sum(won, (o) => o.confirmed_value_inr);
      return {
        campaign_id: id, campaign_name: c.campaign_name, channel: c.channel, owner_name: c.owner_name,
        channel_type: WARM_CHANNELS.includes(c.channel) ? 'warm' : 'cold',
        status: op.status || 'active', budget_inr_ASSUMED: op.budget_inr ?? null,
        touches: roots.length, brands_reached: uniq(roots.map((r) => r.brand_id)).length,
        replies: replies.length, positive_replies: pos.length,
        positive_reply_rate_pct: round(pct(pos.length, roots.length) * 100),
        meetings_held: meetings.length, opt_outs: optouts.length,
        qualified_brands: qualAll.filter((q) => q.sponsor_campaign_id === id && q.qualification_status === 'qualified').length,
        opportunities: opps.length, open_opportunities: open.length, open_pipeline_inr: sum(open, (o) => o.proposed_value_inr),
        confirmed: won.length, lost_or_withdrawn: closedLost.length,
        win_rate_closed_pct: round(pct(won.length, won.length + closedLost.length) * 100),
        opp_to_confirmed_pct: round(pct(won.length, opps.length) * 100),
        confirmed_value_inr: wonVal,
        touches_per_confirmed: won.length ? round(roots.length / won.length) : null,
        cost_per_confirmed_inr_ASSUMED: op.budget_inr != null && won.length ? Math.round(op.budget_inr / won.length) : null,
        value_per_touch_inr: roots.length ? Math.round(wonVal / roots.length) : 0,
        last_touch_at: I.length ? I.map((i) => i.occurred_at).sort().slice(-1)[0] : null,
      };
    });
  }

  /* ---------- forecast: stage x channel-type win probabilities from closed history ---------- */
  function forecast(state, asOf, Spre) {
    const S = Spre || snapshot(state, asOf);
    // probability an opp that reached stage s eventually confirms, from opps closed by cutoff, by channel type
    const closed = S.opps.filter((o) => ['partner_confirmed', 'lost', 'withdrawn'].includes(o.stage));
    const probs = {};
    for (const type of ['warm', 'cold', 'all']) {
      probs[type] = {};
      for (const st of OPEN_STAGES) {
        const r = STAGE_RANK[st];
        const pool = closed.filter((o) => (type === 'all' || ((WARM_CHANNELS.includes(o.channel) ? 'warm' : 'cold') === type)) && o.max_stage_reached && STAGE_RANK[o.max_stage_reached] >= r);
        const won = pool.filter((o) => o.stage === 'partner_confirmed').length;
        probs[type][st] = { p: pool.length ? won / pool.length : null, n: pool.length };
      }
    }
    const open = S.opps.filter((o) => OPEN_STAGES.includes(o.stage));
    const days = Math.ceil((Date.parse(S.C.event.event_starts_at) - Date.parse(S.cut)) / 86400000);
    const rows = open.map((o) => {
      const type = WARM_CHANNELS.includes(o.channel) ? 'warm' : 'cold';
      let e = probs[type][o.stage]; let basis = type;
      if (!e || e.p == null || e.n < 5) { e = probs.all[o.stage]; basis = 'all (thin ' + type + ' sample)'; }
      const p = e && e.p != null ? e.p : 0;
      return { opportunity_id: o.opportunity_id, brand_name: o.brand_name, stage: o.stage, channel_type: type, proposed_value_inr: o.proposed_value_inr, win_prob: round(p, 3), basis, sample_n: e ? e.n : 0, expected_inr: Math.round(o.proposed_value_inr * p), days_in_stage: o.days_in_stage };
    });
    return { as_of: S.asOf, days_to_event: days, event_over: days <= 0, stage_probabilities: probs, open: rows,
      weighted_open_inr: sum(rows, (r) => r.expected_inr),
      projected_confirmed_value_inr: sum(S.opps.filter((o) => o.stage === 'partner_confirmed'), (o) => o.confirmed_value_inr) + (days > 0 ? sum(rows, (r) => r.expected_inr) : 0),
      caveat: 'Probabilities are empirical win rates of opportunities CLOSED by the cutoff that reached the same stage, split warm (introduction / web_inbound) vs cold (email / linkedin). Small samples; not causal. If the event has started, open deals are not counted in the projection.' };
  }

  /* ---------- breakdowns ---------- */
  function breakdown(state, asOf, dim) {
    const S = snapshot(state, asOf);
    const key = { industry: 'industry', owner: 'owner_name', campaign: 'campaign_name', support_type: 'support_type', stage: 'stage', channel: 'channel' }[dim] || 'industry';
    const g = {};
    for (const o of S.opps) { const k = o[key] || '(none)'; (g[k] = g[k] || []).push(o); }
    const out = Object.entries(g).map(([k, a]) => {
      const won = a.filter((o) => o.stage === 'partner_confirmed'); const closed = a.filter((o) => ['partner_confirmed', 'lost', 'withdrawn'].includes(o.stage));
      return { [dim]: k, opportunities: a.length, confirmed: won.length, open: a.filter((o) => OPEN_STAGES.includes(o.stage)).length,
        win_rate_closed_pct: round(pct(won.length, closed.length) * 100), confirmed_value_inr: sum(won, (o) => o.confirmed_value_inr),
        avg_confirmed_inr: won.length ? Math.round(sum(won, (o) => o.confirmed_value_inr) / won.length) : null, open_pipeline_inr: sum(a.filter((o) => OPEN_STAGES.includes(o.stage)), (o) => o.proposed_value_inr) };
    }).sort((a, b) => b.confirmed_value_inr - a.confirmed_value_inr);
    if (dim === 'industry') for (const r of out) r.brands_in_research = S.brands.filter((b) => b.industry === r.industry).length;
    if (dim === 'owner') for (const r of out) r.brands_owned = S.brands.filter((b) => b.owner_name === r.owner).length;
    return { as_of: S.asOf, dimension: dim, rows: out, note: dim === 'owner' ? 'Owner = opportunity owner on the latest version (can differ from brand owner).' : undefined };
  }

  /* ---------- time series (weekly/daily) ---------- */
  function timeseries(state, asOf, metric, grain = 'week', campaignId) {
    const S = snapshot(state, asOf);
    const start = dayOf(S.C.event.history_start) || '2025-01-15';
    const bucket = (d) => {
      if (grain === 'day') return d;
      const t = new Date(d + 'T00:00:00Z'); const wd = (t.getUTCDay() + 6) % 7; t.setUTCDate(t.getUTCDate() - wd); return t.toISOString().slice(0, 10);
    };
    let events = [];
    const I = campaignId ? S.inter.filter((i) => i.sponsor_campaign_id === campaignId) : S.inter;
    const evMap = { touches: (i) => ROOT_TOUCH.includes(i.event_type), replies: (i) => i.event_type === 'replied', positive_replies: (i) => i.event_type === 'replied' && i.outcome === 'positive', meetings_held: (i) => i.event_type === 'meeting_held', meetings_booked: (i) => i.event_type === 'meeting_booked', opt_outs: (i) => i.event_type === 'opt_out' };
    if (evMap[metric]) events = I.filter(evMap[metric]).map((i) => ({ d: dayOf(i.occurred_at), v: 1 }));
    else if (metric === 'confirmations' || metric === 'confirmed_value' || metric === 'proposals_sent') {
      const st = metric === 'proposals_sent' ? 'proposal_sent' : 'partner_confirmed';
      const firstAt = new Map();
      for (const h of S.hist) if (h.stage === st && (!firstAt.has(h.opportunity_id) || h.effective_at < firstAt.get(h.opportunity_id).effective_at)) firstAt.set(h.opportunity_id, h);
      for (const [oid, h] of firstAt) {
        const o = S.opps.find((x) => x.opportunity_id === oid); if (!o) continue; if (campaignId && o.campaign_id !== campaignId) continue;
        const v = metric === 'confirmed_value' ? (Number(h.confirmed_value_inr) || Number(h.proposed_value_inr) || 0) : 1;
        events.push({ d: dayOf(h.effective_at), v });
      }
    } else if (metric === 'cash_collected') {
      events = collectionsFor(state, S).rows.map((p) => ({ d: dayOf(p.paid_at), v: Number(p.amount_inr) }));
    } else return { error: 'Unknown metric. Use one of: touches, replies, positive_replies, meetings_booked, meetings_held, opt_outs, proposals_sent, confirmations, confirmed_value, cash_collected' };
    const g = {};
    for (const e of events) { if (!e.d) continue; const b = bucket(e.d); g[b] = (g[b] || 0) + e.v; }
    const keys = []; let cur = bucket(start); const end = S.asOf;
    while (cur <= end) { keys.push(cur); const t = new Date(cur + 'T00:00:00Z'); t.setUTCDate(t.getUTCDate() + (grain === 'day' ? 1 : 7)); cur = t.toISOString().slice(0, 10); }
    let cum = 0;
    const series = keys.map((k) => { cum += g[k] || 0; return { period_start: k, value: g[k] || 0, cumulative: cum }; });
    return { as_of: S.asOf, metric, grain, campaign_id: campaignId || 'ALL', series, total: cum, note: metric === 'confirmed_value' ? 'Value counted on the first date an opportunity reached partner_confirmed (later withdrawals are not subtracted in this series).' : undefined };
  }

  /* ---------- entity lookups ---------- */
  function findBrand(S, q) {
    if (!q) return null; const s = String(q).toLowerCase().trim();
    return S.C.brands.find((b) => b.brand_id.toLowerCase() === s) || S.C.brands.find((b) => b.brand_name.toLowerCase() === s) || S.C.brands.find((b) => b.brand_name.toLowerCase().includes(s));
  }
  function brandDetail(state, asOf, q) {
    const S = snapshot(state, asOf); const b = findBrand(S, q);
    if (!b) return { error: `No brand matching "${q}".` };
    if (b.created_at && b.created_at > S.cut) return { error: `${b.brand_name} was not yet in the research list on ${S.asOf} (added ${b.created_at}).` };
    const q2 = S.C.qualification.filter((x) => x.brand_id === b.brand_id && x.effective_at <= S.cut).sort((a, c) => (a.effective_at < c.effective_at ? -1 : 1));
    const I = S.inter.filter((i) => i.brand_id === b.brand_id).sort((a, c) => (a.occurred_at < c.occurred_at ? -1 : 1));
    return { as_of: S.asOf, brand: b, contacts: S.contacts.filter((c) => c.brand_id === b.brand_id).map((c) => ({ contact_id: c.contact_id, contact_name: c.contact_name, job_title: c.job_title })),
      qualification_current: q2.slice(-1)[0] || null, qualification_history: q2.map((x) => ({ at: x.effective_at, status: x.qualification_status, reason: x.reason, campaign: x.source_campaign_name })),
      interactions: I.map((i) => ({ at: i.occurred_at, campaign: i.campaign_name, contact: i.contact_name, event: i.event_type, outcome: i.outcome })),
      opportunities: S.opps.filter((o) => o.brand_id === b.brand_id),
      activations: S.C.activations.filter((a) => a.brand_id === b.brand_id && a.linked_at <= S.cut),
      tasks: (state.ext.tasks || []).filter((t) => t.brand_id === b.brand_id) };
  }
  function opportunityDetail(state, asOf, q) {
    const S = snapshot(state, asOf); const s = String(q || '').toLowerCase();
    const o = S.opps.find((x) => x.opportunity_id.toLowerCase() === s) || S.opps.find((x) => x.brand_name.toLowerCase() === s) || S.opps.find((x) => x.opportunity_name.toLowerCase().includes(s));
    if (!o) return { error: `No opportunity matching "${q}" as of ${S.asOf}.` };
    const h = S.hist.filter((x) => x.opportunity_id === o.opportunity_id).sort((a, c) => (a.effective_at < c.effective_at ? -1 : 1)).map((x) => ({ at: x.effective_at, stage: x.stage, proposed: x.proposed_value_inr, confirmed: x.confirmed_value_inr, owner: x.owner_name }));
    const col = collectionsFor(state, S).rows.filter((p) => p.opportunity_id === o.opportunity_id);
    return { as_of: S.asOf, opportunity: o, history: h, collections_SIMULATED: col, collected_inr_SIMULATED: sum(col, (p) => p.amount_inr) };
  }

  /* ---------- stalled deals / bottlenecks ---------- */
  function diagnostics(state, asOf) {
    const S = snapshot(state, asOf);
    const cm = campaignMetrics(state, asOf); const f = funnel(state, asOf); const fc = forecast(state, asOf, S); const ov = overview(state, asOf);
    const stalled = S.opps.filter((o) => OPEN_STAGES.includes(o.stage) && o.days_in_stage != null && o.days_in_stage >= 14).sort((a, b) => b.proposed_value_inr - a.proposed_value_inr)
      .map((o) => ({ opportunity_id: o.opportunity_id, brand_name: o.brand_name, stage: o.stage, days_in_stage: o.days_in_stage, proposed_value_inr: o.proposed_value_inr, campaign: o.campaign_name, owner: o.owner_name }));
    const steps = f.steps.slice(1).filter((s) => s.conv_from_prev_pct != null);
    const worstStep = steps.slice().sort((a, b) => a.conv_from_prev_pct - b.conv_from_prev_pct)[0];
    const warm = cm.filter((c) => c.channel_type === 'warm'); const cold = cm.filter((c) => c.channel_type === 'cold');
    const agg = (a) => ({ campaigns: a.map((c) => c.campaign_name), touches: sum(a, (c) => c.touches), opportunities: sum(a, (c) => c.opportunities), confirmed: sum(a, (c) => c.confirmed), confirmed_value_inr: sum(a, (c) => c.confirmed_value_inr), open_pipeline_inr: sum(a, (c) => c.open_pipeline_inr) });
    const W = agg(warm), Cd = agg(cold); const tot = W.touches + Cd.touches;
    const tasks = state.ext.tasks || []; const overdue = tasks.filter((t) => t.status !== 'done' && t.due_date && t.due_date < S.asOf);
    const flags = [];
    if (tot && Cd.touches / tot > 0.5 && Cd.confirmed / Math.max(1, Cd.opportunities) < 0.1) flags.push(`Effort mismatch: cold channels took ${round(Cd.touches / tot * 100)}% of outreach touches but produced ${Cd.confirmed} of ${W.confirmed + Cd.confirmed} confirmations.`);
    if (stalled.length) flags.push(`${stalled.length} open opportunities have sat in the same stage for 14+ days (₹${sum(stalled, (s) => s.proposed_value_inr).toLocaleString('en-IN')} proposed).`);
    if (ov.confirmed_partnerships_goal && ov.confirmed_partnerships < ov.confirmed_partnerships_goal) flags.push(`Confirmed partnerships ${ov.confirmed_partnerships} vs goal ${ov.confirmed_partnerships_goal} (${ov.confirmed_goal_attainment_pct}%).`);
    if (overdue.length) flags.push(`${overdue.length} tasks are overdue.`);
    for (const c of cm) if (c.status === 'active' && c.opportunities >= 5 && c.confirmed === 0) flags.push(`${c.campaign_name}: ${c.opportunities} opportunities, 0 confirmed — candidate to change or stop.`);
    return { as_of: S.asOf, flags, weakest_funnel_step: worstStep, warm_vs_cold: { warm: W, cold: Cd, cold_share_of_touches_pct: round(pct(Cd.touches, tot) * 100) }, stalled_opportunities: stalled, overdue_tasks: overdue, forecast_weighted_open_inr: fc.weighted_open_inr };
  }

  /* ---------- generic query tool (for unfamiliar questions) ---------- */
  const TABLES = {
    brands: (S) => S.brands.map((b) => ({ ...b, qualification_status: (S.qualLatest.get(b.brand_id) || {}).qualification_status || 'none' })),
    contacts: (S) => S.contacts,
    campaigns: (S) => S.C.campaigns,
    interactions: (S) => S.inter,
    opportunities: (S) => S.opps,
    qualification_latest: (S) => [...S.qualLatest.values()].filter((q) => S.brandIdx.has(q.brand_id)),
    qualification_history: (S) => S.C.qualification.filter((q) => q.effective_at <= S.cut),
    opportunity_history: (S) => S.hist,
    activations: (S) => S.C.activations.filter((a) => a.linked_at <= S.cut),
    targets: (S) => S.C.targets,
  };
  function applyFilter(rows, filters) {
    if (!filters || !filters.length) return rows;
    return rows.filter((r) => filters.every((f) => {
      const v = r[f.field]; const x = f.value;
      switch (f.op || 'eq') {
        case 'eq': return String(v).toLowerCase() === String(x).toLowerCase();
        case 'neq': return String(v).toLowerCase() !== String(x).toLowerCase();
        case 'in': return (Array.isArray(x) ? x : String(x).split(',')).map((y) => String(y).trim().toLowerCase()).includes(String(v).toLowerCase());
        case 'contains': return String(v ?? '').toLowerCase().includes(String(x).toLowerCase());
        case 'gt': return Number(v) > Number(x) || (isNaN(Number(x)) && String(v) > String(x));
        case 'gte': return Number(v) >= Number(x) || (isNaN(Number(x)) && String(v) >= String(x));
        case 'lt': return Number(v) < Number(x) || (isNaN(Number(x)) && String(v) < String(x));
        case 'lte': return Number(v) <= Number(x) || (isNaN(Number(x)) && String(v) <= String(x));
        case 'is_null': return v == null || v === '';
        case 'not_null': return !(v == null || v === '');
        default: return true;
      }
    }));
  }
  function query(state, asOf, args) {
    const S = snapshot(state, asOf);
    const t = TABLES[args.table]; if (!t) return { error: 'Unknown table. Options: ' + Object.keys(TABLES).join(', ') };
    let rows = applyFilter(t(S), args.filters);
    const agg = args.aggregate || 'count'; const field = args.field;
    const calc = (a) => {
      switch (agg) {
        case 'count': return a.length;
        case 'count_distinct': return new Set(a.map((r) => r[field])).size;
        case 'sum': return sum(a, (r) => r[field]);
        case 'avg': return a.length ? round(sum(a, (r) => r[field]) / a.length, 2) : null;
        case 'min': return a.length ? a.map((r) => r[field]).sort()[0] : null;
        case 'max': return a.length ? a.map((r) => r[field]).sort().slice(-1)[0] : null;
        case 'list': return a.slice(0, args.limit || 50);
        default: return a.length;
      }
    };
    if (args.group_by) {
      const g = {}; for (const r of rows) { const k = r[args.group_by] ?? '(none)'; (g[k] = g[k] || []).push(r); }
      const out = Object.entries(g).map(([k, a]) => ({ [args.group_by]: k, value: calc(a), rows: a.length }));
      out.sort((a, b) => (typeof b.value === 'number' ? b.value - a.value : 0));
      return { as_of: S.asOf, table: args.table, aggregate: agg, field, group_by: args.group_by, groups: out.slice(0, args.limit || 50), total_rows: rows.length };
    }
    return { as_of: S.asOf, table: args.table, aggregate: agg, field, value: calc(rows), matched_rows: rows.length };
  }

  /* ---------- safe calculator ---------- */
  function calculate(expr) {
    const e = String(expr).replace(/,/g, '').replace(/\s+/g, '');
    if (!/^[0-9+\-*/().%]+$/.test(e)) return { error: 'Only numbers and + - * / ( ) % allowed.' };
    let i = 0;
    const peek = () => e[i];
    function num() { let st = i; while (/[0-9.]/.test(e[i] || '')) i++; if (st === i) throw new Error('bad number at ' + i); return parseFloat(e.slice(st, i)); }
    function factor() { if (peek() === '-') { i++; return -factor(); } if (peek() === '(') { i++; const v = expr2(); if (e[i++] !== ')') throw new Error('missing )'); return post(v); } return post(num()); }
    function post(v) { if (peek() === '%') { i++; return v / 100; } return v; }
    function term() { let v = factor(); while (peek() === '*' || peek() === '/') { const op = e[i++]; const r = factor(); v = op === '*' ? v * r : v / r; } return v; }
    function expr2() { let v = term(); while (peek() === '+' || peek() === '-') { const op = e[i++]; const r = term(); v = op === '+' ? v + r : v - r; } return v; }
    try { const v = expr2(); if (i !== e.length) throw new Error('unexpected ' + e[i]); return { expression: expr, result: round(v, 4) }; } catch (err) { return { error: err.message }; }
  }

  /* ---------- 2026 plan model (assumption-driven, editable) ---------- */
  function planModel(plan) {
    const rows = plan.channels.map((c) => {
      const conv = c.prospects * c.p_conv; const prop = conv * c.p_prop; const signed = prop * c.p_sign;
      const confirmed = signed * c.avg_deal_inr; const cash = confirmed * c.collect_pct;
      return { ...c, conversations: round(conv, 1), proposals: round(prop, 1), signed: round(signed, 1), confirmed_inr: Math.round(confirmed), cash_inr: Math.round(cash), prospect_to_signed_pct: round(c.p_conv * c.p_prop * c.p_sign * 100) };
    });
    return { rows, total_prospects: sum(rows, (r) => r.prospects), total_meetings: round(sum(rows, (r) => r.conversations), 0), total_signed: round(sum(rows, (r) => r.signed), 1),
      total_confirmed_inr: sum(rows, (r) => r.confirmed_inr), total_cash_inr: sum(rows, (r) => r.cash_inr) };
  }

  /* ---------- data dictionary & known gaps ---------- */
  function dataDictionary(state) {
    const C = clean(state);
    return {
      tables: Object.keys(TABLES),
      sample_fields: { brands: ['brand_id', 'brand_name', 'industry', 'owner_name', 'created_at', 'qualification_status'], opportunities: ['opportunity_id', 'brand_name', 'industry', 'campaign_name', 'channel', 'support_type', 'stage', 'max_stage_reached', 'proposed_value_inr', 'confirmed_value_inr', 'owner_name', 'days_in_stage', 'created_at'], interactions: ['interaction_id', 'attempt_id', 'brand_id', 'brand_name', 'contact_name', 'campaign_name', 'sponsor_campaign_id', 'channel', 'event_type', 'outcome', 'occurred_at', 'owner_name'], contacts: ['contact_id', 'contact_name', 'job_title', 'brand_id', 'brand_name'], qualification_latest: ['brand_id', 'brand_name', 'qualification_status', 'reason', 'source_campaign_name', 'sponsor_campaign_id', 'effective_at'] },
      enums: { stages: STAGES, event_types: ['outreach_sent', 'delivered', 'replied', 'meeting_booked', 'meeting_held', 'opt_out', 'introduction_received', 'web_inbound'], reply_outcomes: ['positive', 'neutral', 'not_interested', 'wrong_contact'], qualification: ['unreviewed', 'engaged', 'qualified', 'unqualified', 'dormant'], channels: ['email', 'linkedin', 'introduction', 'web_inbound'] },
      source_facts: { event: C.event, duplicate_rows_removed: C.dupCounts },
      NOT_IN_SOURCE_DATA: [
        'Bank receipts / cash actually received (confirmed_value is a reported value). The app has a SIMULATED collections ledger, clearly flagged.',
        'Marketing or outreach spend per sponsor campaign (budgets in the app are ASSUMED planning inputs).',
        'Contact-level demographics, brand size/revenue, or why a deal was lost (no loss-reason field).',
        'Causal uplift of sponsor activations on attendance (activations are associations only).',
        'Email open/click data, call recordings, or proposal documents.',
        'Any data after 2025-04-20 or for other festivals/years.',
      ],
    };
  }

  root.Engine = { snapshot, clean, overview, funnel, campaignMetrics, forecast, breakdown, timeseries, brandDetail, opportunityDetail, diagnostics, query, calculate, planModel, dataDictionary, collectionsFor, cutoffOf, dayOf, STAGES, OPEN_STAGES, STAGE_RANK, ROOT_TOUCH, round, sum };
})(typeof window !== 'undefined' ? window : globalThis);
