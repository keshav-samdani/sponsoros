/* =====================================================================
   SponsorOS store: state, persistence (localStorage), and every mutation.
   Source tables stay in the dataset's own shape; edits are appended as new
   full-state history versions, so snapshots / "as of" stay correct.
   Layers that are NOT in the source data live under state.ext and carry
   a `source` flag ('simulated' | 'assumed' | 'user' | 'copilot').
   ===================================================================== */
(function (root) {
  'use strict';
  const KEY = 'sponsoros.v1';
  const E = root.Engine;

  // ---- deterministic pseudo-random (so the simulated ledger is reproducible) ----
  function hash(s) { let h = 2166136261; for (const ch of String(s)) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b); h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35); h ^= h >>> 16; return (h >>> 0) / 4294967295; }
  function addDays(ts, d) { const t = new Date(ts.slice(0, 19) + 'Z'); t.setUTCDate(t.getUTCDate() + d); return t.toISOString().slice(0, 19); }

  function simulateCollections(src) {
    // SIMULATED: 50% advance after signing, 50% balance due 7 days before the event.
    const st = { src, ext: {} }; const S = E.snapshot(st, E.dayOf(src.event[0].history_end));
    const out = []; const eventStart = src.event[0].event_starts_at; const balanceDue = addDays(eventStart, -7).slice(0, 10) + 'T18:00:00';
    for (const o of S.opps.filter((x) => x.stage === 'partner_confirmed' && x.support_type === 'cash')) {
      const signed = o.stage_since; const v = o.confirmed_value_inr; const r = hash(o.opportunity_id); const r2 = hash(o.opportunity_id + 'b');
      const adv = Math.round(v * 0.5); const bal = v - adv;
      out.push({ payment_id: 'PAY-' + o.opportunity_id + '-A', opportunity_id: o.opportunity_id, brand_name: o.brand_name, kind: 'advance_50pct', amount_inr: adv, due_at: addDays(signed, 7), paid_at: addDays(signed, 2 + Math.floor(r * 12)), source: 'simulated' });
      // ~25% pay balance late (after event start), the rest between due-10d and due+3d
      const late = r2 < 0.25; const paid = late ? addDays(eventStart, 2 + Math.floor(r2 * 20)) : addDays(balanceDue, -10 + Math.floor(r2 * 14));
      out.push({ payment_id: 'PAY-' + o.opportunity_id + '-B', opportunity_id: o.opportunity_id, brand_name: o.brand_name, kind: 'balance_50pct', amount_inr: bal, due_at: balanceDue, paid_at: paid, source: 'simulated' });
    }
    return out;
  }

  const DEFAULT_CAMPAIGN_OPS = {
    SC01: { status: 'active', budget_inr: 15000, notes: 'Email tool + list cleanup (assumed)' },
    SC02: { status: 'active', budget_inr: 10000, notes: 'Alumni coffee meetings (assumed)' },
    SC03: { status: 'active', budget_inr: 24000, notes: 'LinkedIn Sales Navigator, 3 seats x 2 months (assumed)' },
    SC04: { status: 'active', budget_inr: 20000, notes: 'Partner page + form promotion (assumed)' },
    SC05: { status: 'active', budget_inr: 30000, notes: 'Creator referral fees / gifting (assumed)' },
    SC06: { status: 'active', budget_inr: 5000, notes: 'Revival sequence (assumed)' },
  };

  const DEFAULT_TASKS = [
    { task_id: 'T001', title: 'Decide: close or kill the cold-channel deals stuck in negotiating', owner_name: 'Riya Kapoor', due_date: '2025-03-28', status: 'open', priority: 'high', campaign_id: 'SC03', notes: 'None of the cold-sourced opportunities has converted yet.' },
    { task_id: 'T002', title: 'Ask every confirmed partner for one warm introduction', owner_name: 'Riya Kapoor', due_date: '2025-03-20', status: 'in_progress', priority: 'high', campaign_id: 'SC02', notes: '' },
    { task_id: 'T003', title: 'Chase balance payment from Beardo', owner_name: 'Riya Kapoor', due_date: '2025-04-05', status: 'open', priority: 'medium', opportunity_id: 'O001', brand_id: 'A001', notes: '' },
    { task_id: 'T004', title: 'Pause the Past Conversation Revival sequence', owner_name: 'Kabir Shah', due_date: '2025-03-18', status: 'done', priority: 'medium', campaign_id: 'SC06', notes: '' },
    { task_id: 'T005', title: 'Publish partner case study: Mosaic Mobility x College Partnerships', owner_name: 'Nisha Rao', due_date: '2025-04-02', status: 'open', priority: 'low', brand_id: 'A003', notes: '' },
    { task_id: 'T006', title: 'Rewrite cold email offer with last year\'s footfall data', owner_name: 'Kabir Shah', due_date: '2025-03-25', status: 'open', priority: 'medium', campaign_id: 'SC01', notes: '' },
  ].map((t) => ({ ...t, source: 'seeded', created_at: '2025-03-15T10:00:00', created_by: 'seed' }));

  const DEFAULT_PLAN = {
    title: 'CampusFest Mumbai 2027: sponsorship cash plan (assumptions, editable)',
    window: '1 Dec 2026 – 5 Feb 2027 (festival 13–14 Feb 2027)',
    scenario: 'base',
    scenarios: {
      base: [
        { key: 'renewal', name: 'Renew 2025 partners + tier upsell', prospects: 24, p_conv: 0.83, p_prop: 0.85, p_sign: 0.77, avg_deal_inr: 125000, collect_pct: 0.9, evidence: '24 confirmed partners in 2025; avg ₹93k; upsell via tiers' },
        { key: 'warm_intro', name: 'Warm referral engine (alumni + partner intros)', prospects: 35, p_conv: 0.86, p_prop: 0.73, p_sign: 0.64, avg_deal_inr: 140000, collect_pct: 0.85, evidence: '2025 intros: 8 brands → 8 meetings → 8 confirmed; haircut for scale' },
        { key: 'creator', name: 'Creator & community referrals', prospects: 30, p_conv: 0.8, p_prop: 0.67, p_sign: 0.75, avg_deal_inr: 85000, collect_pct: 0.85, evidence: '2025: 19 brands → 15 meetings → 9 confirmed (47%)' },
        { key: 'inbound', name: 'Self-serve partner page + pay-to-book', prospects: 30, p_conv: 0.77, p_prop: 0.61, p_sign: 0.79, avg_deal_inr: 80000, collect_pct: 0.85, evidence: '2025 form: 17 brands → 13 meetings → 7 confirmed (41%)' },
        { key: 'anchor', name: 'Anchor / title sponsor sprint', prospects: 15, p_conv: 0.53, p_prop: 0.5, p_sign: 0.25, avg_deal_inr: 1200000, collect_pct: 0.75, evidence: 'No 2025 precedent (max deal ₹2L); Mumbai fest benchmarks' },
        { key: 'cold', name: 'Cold outbound (capped test cell)', prospects: 80, p_conv: 0.15, p_prop: 0.42, p_sign: 0.2, avg_deal_inr: 70000, collect_pct: 0.85, evidence: '2025 cold: 141 brands, 33 opps, 0 confirmed' },
      ],
      stretch: [
        { key: 'renewal', name: 'Renew 2025 partners + tier upsell', prospects: 24, p_conv: 0.88, p_prop: 0.9, p_sign: 0.84, avg_deal_inr: 140000, collect_pct: 0.9, evidence: 'Stretch: 16 of 24 renew' },
        { key: 'warm_intro', name: 'Warm referral engine (alumni + partner intros)', prospects: 50, p_conv: 0.86, p_prop: 0.72, p_sign: 0.65, avg_deal_inr: 150000, collect_pct: 0.85, evidence: 'Stretch: 50 intros' },
        { key: 'creator', name: 'Creator & community referrals', prospects: 40, p_conv: 0.8, p_prop: 0.67, p_sign: 0.75, avg_deal_inr: 90000, collect_pct: 0.85, evidence: 'Stretch: 40 referrals' },
        { key: 'inbound', name: 'Self-serve partner page + pay-to-book', prospects: 45, p_conv: 0.78, p_prop: 0.6, p_sign: 0.76, avg_deal_inr: 85000, collect_pct: 0.88, evidence: 'Stretch: 45 inbound' },
        { key: 'anchor', name: 'Anchor / title sponsor sprint', prospects: 20, p_conv: 0.6, p_prop: 0.5, p_sign: 0.33, avg_deal_inr: 1400000, collect_pct: 0.75, evidence: 'Stretch: title ₹20L + associate ₹8L' },
        { key: 'cold', name: 'Cold outbound (capped test cell)', prospects: 80, p_conv: 0.15, p_prop: 0.42, p_sign: 0.4, avg_deal_inr: 75000, collect_pct: 0.85, evidence: 'Stretch: 2 deals' },
      ],
    },
    inventory: [
      { tier: 'Title partner', slots: 1, price_inr: 2000000 },
      { tier: 'Associate partner', slots: 3, price_inr: 800000 },
      { tier: 'Category partner', slots: 12, price_inr: 250000 },
      { tier: 'Zone / event partner', slots: 25, price_inr: 100000 },
      { tier: 'Stall & sampling', slots: 40, price_inr: 50000 },
    ],
  };

  function freshState(src, name) {
    return {
      meta: { version: 1, dataset: name || 'Sponsor_Dataset.xlsx (original)', loaded_at: new Date().toISOString(), seq: 0 },
      src: JSON.parse(JSON.stringify(src)),
      ext: { tasks: JSON.parse(JSON.stringify(DEFAULT_TASKS)), collections: simulateCollections(src), campaignOps: JSON.parse(JSON.stringify(DEFAULT_CAMPAIGN_OPS)), decisions: [], log: [], plan: JSON.parse(JSON.stringify(DEFAULT_PLAN)) },
      ui: { asOf: E.dayOf(src.event[0].history_end) },
    };
  }

  const listeners = new Set();
  const Store = {
    state: null,
    storage: (typeof localStorage !== 'undefined') ? localStorage : null,
    init(src) {
      let s = null;
      try { const raw = this.storage && this.storage.getItem(KEY); if (raw) s = JSON.parse(raw); } catch (e) { s = null; }
      this.state = s && s.src && s.ext ? s : freshState(src);
      if (!this.state.ext.plan) this.state.ext.plan = JSON.parse(JSON.stringify(DEFAULT_PLAN));
      this.save(false);
      return this.state;
    },
    save(notify = true) {
      try { this.storage && this.storage.setItem(KEY, JSON.stringify(this.state)); } catch (e) { console.warn('save failed', e); }
      if (notify) listeners.forEach((f) => f(this.state));
    },
    subscribe(f) { listeners.add(f); return () => listeners.delete(f); },
    reset(src, name) { this.state = freshState(src, name); this.save(); },
    loadDataset(src, name) { const asOf = E.dayOf(src.event[0].history_end); const keepPlan = this.state && this.state.ext.plan; this.state = freshState(src, name); if (keepPlan) this.state.ext.plan = keepPlan; this.state.ui.asOf = asOf; this.save(); },
    setAsOf(d) { this.state.ui.asOf = d; this.save(); },
    nextId(prefix) { this.state.meta.seq = (this.state.meta.seq || 0) + 1; return `${prefix}${String(this.state.meta.seq).padStart(4, '0')}`; },
    log(actor, action, detail) { this.state.ext.log.unshift({ at: new Date().toISOString(), actor, action, detail }); this.state.ext.log = this.state.ext.log.slice(0, 300); },

    /* time stamp for an edit made while viewing date `asOf` */
    editStamp(rows, key, id) {
      const base = (this.state.ui.asOf || '2025-04-20') + 'T12:00:00';
      const later = rows.filter((r) => r[key] === id).map((r) => r.effective_at || r.occurred_at).filter(Boolean).sort().slice(-1)[0];
      if (later && later >= base) { const t = new Date(later + 'Z'); t.setUTCMinutes(t.getUTCMinutes() + 1); return { ts: t.toISOString().slice(0, 19), shifted: true }; }
      return { ts: base, shifted: false };
    },

    /* ---------------- mutations ---------------- */
    addTask(t, actor = 'user') {
      if (!t.title) throw new Error('title is required');
      const row = { task_id: this.nextId('T'), title: t.title, owner_name: t.owner_name || 'Unassigned', due_date: t.due_date || null, status: t.status || 'open', priority: t.priority || 'medium', campaign_id: t.campaign_id || null, opportunity_id: t.opportunity_id || null, brand_id: t.brand_id || null, notes: t.notes || '', source: actor, created_at: new Date().toISOString().slice(0, 19), created_by: actor };
      this.state.ext.tasks.push(row); this.log(actor, 'create_task', row.task_id + ' ' + row.title); this.save(); return row;
    },
    updateTask(id, patch, actor = 'user') {
      const t = this.state.ext.tasks.find((x) => x.task_id === id); if (!t) throw new Error('No task ' + id);
      const allowed = ['title', 'owner_name', 'due_date', 'status', 'priority', 'notes', 'campaign_id', 'opportunity_id', 'brand_id'];
      for (const k of allowed) if (patch[k] !== undefined) t[k] = patch[k];
      this.log(actor, 'update_task', id + ' ' + JSON.stringify(patch)); this.save(); return t;
    },
    deleteTask(id, actor = 'user') { this.state.ext.tasks = this.state.ext.tasks.filter((x) => x.task_id !== id); this.log(actor, 'delete_task', id); this.save(); },

    updateOpportunity(id, patch, actor = 'user') {
      const S = E.snapshot(this.state, this.state.ui.asOf);
      const cur = S.opps.find((o) => o.opportunity_id === id);
      const all = E.clean(this.state).oppHistory;
      const latestAny = all.filter((h) => h.opportunity_id === id).sort((a, b) => (a.effective_at < b.effective_at ? -1 : 1)).slice(-1)[0];
      if (!cur && !latestAny) throw new Error('No opportunity ' + id);
      const base = latestAny || {};
      const stage = patch.stage || (cur ? cur.stage : base.stage);
      if (!E.STAGES.includes(stage)) throw new Error('Invalid stage ' + stage);
      const proposed = patch.proposed_value_inr != null ? Number(patch.proposed_value_inr) : Number(cur ? cur.proposed_value_inr : base.proposed_value_inr) || 0;
      let confirmed = patch.confirmed_value_inr != null ? Number(patch.confirmed_value_inr) : (stage === 'partner_confirmed' ? (Number(cur ? cur.confirmed_value_inr : base.confirmed_value_inr) || proposed) : 0);
      if (stage !== 'partner_confirmed') confirmed = 0;
      const { ts, shifted } = this.editStamp(all, 'opportunity_id', id);
      const o = E.clean(this.state).opportunities.find((x) => x.opportunity_id === id);
      const row = { opportunity_name: o.opportunity_name, brand_name: o.brand_name, stage, proposed_value_inr: proposed, confirmed_value_inr: confirmed, owner_name: patch.owner_name || base.owner_name || null, effective_at: ts, history_id: this.nextId('OHU'), opportunity_id: id, brand_id: o.brand_id, owner_id: base.owner_id || null };
      this.state.src.oppHistory.push(row); this.log(actor, 'update_opportunity', `${id} → ${stage} ₹${proposed}${shifted ? ' (stamped after later version)' : ''}`); this.save();
      return { ...row, note: shifted ? `A later version existed, so this edit is stamped ${ts}; move the as-of date forward to see it.` : undefined };
    },
    addOpportunity(p, actor = 'user') {
      const C = E.clean(this.state); const b = C.brands.find((x) => x.brand_id === p.brand_id || x.brand_name.toLowerCase() === String(p.brand_name || '').toLowerCase());
      if (!b) throw new Error('Unknown brand'); const camp = C.campaigns.find((c) => c.sponsor_campaign_id === p.campaign_id) || C.campaigns[0];
      const ts = (this.state.ui.asOf || '2025-04-20') + 'T11:00:00'; const id = this.nextId('OU');
      this.state.src.opportunities.push({ opportunity_name: `${b.brand_name} festival partnership`, brand_name: b.brand_name, primary_contact_name: p.contact_name || null, originating_campaign_name: camp.campaign_name, support_type: p.support_type || 'cash', created_at: ts, opportunity_id: id, brand_id: b.brand_id, primary_contact_id: null, sponsor_campaign_id: camp.sponsor_campaign_id });
      this.state.src.oppHistory.push({ opportunity_name: `${b.brand_name} festival partnership`, brand_name: b.brand_name, stage: p.stage || 'prospecting', proposed_value_inr: Number(p.proposed_value_inr) || 0, confirmed_value_inr: 0, owner_name: p.owner_name || b.owner_name, effective_at: ts, history_id: this.nextId('OHU'), opportunity_id: id, brand_id: b.brand_id, owner_id: null });
      this.log(actor, 'add_opportunity', id + ' ' + b.brand_name); this.save(); return { opportunity_id: id };
    },
    addBrand(p, actor = 'user') {
      if (!p.brand_name) throw new Error('brand_name required');
      const id = this.nextId('AU'); const ts = (this.state.ui.asOf || '2025-04-20') + 'T08:00:00';
      this.state.src.brands.push({ brand_name: p.brand_name, industry: p.industry || 'Other', owner_name: p.owner_name || 'Unassigned', created_at: ts, brand_id: id, owner_id: null });
      this.state.src.qualification.push({ brand_name: p.brand_name, qualification_status: 'unreviewed', reason: 'Added in SponsorOS.', source_campaign_name: null, effective_at: ts, history_id: this.nextId('BQU'), brand_id: id, sponsor_campaign_id: p.campaign_id || null });
      this.log(actor, 'add_brand', id + ' ' + p.brand_name); this.save(); return { brand_id: id };
    },
    logInteraction(p, actor = 'user') {
      const C = E.clean(this.state); const b = C.brands.find((x) => x.brand_id === p.brand_id || x.brand_name.toLowerCase() === String(p.brand_name || '').toLowerCase());
      if (!b) throw new Error('Unknown brand'); const camp = C.campaigns.find((c) => c.sponsor_campaign_id === p.campaign_id); if (!camp) throw new Error('Unknown campaign');
      const c = C.contacts.find((x) => x.brand_id === b.brand_id) || {};
      const outcomeDefault = { outreach_sent: 'sent', delivered: 'delivered', replied: 'neutral', meeting_booked: 'scheduled', meeting_held: 'attended', opt_out: 'do_not_contact', introduction_received: 'introduced', web_inbound: 'interest_submitted' };
      if (!outcomeDefault[p.event_type]) throw new Error('Invalid event_type');
      const ts = p.occurred_at || (this.state.ui.asOf || '2025-04-20') + 'T15:00:00';
      const row = { brand_name: b.brand_name, contact_name: c.contact_name || null, campaign_name: camp.campaign_name, channel: camp.channel, event_type: p.event_type, outcome: p.outcome || outcomeDefault[p.event_type], summary: p.summary || 'Logged in SponsorOS.', occurred_at: ts, interaction_id: this.nextId('SIU'), attempt_id: this.nextId('SAU'), origin_interaction_id: null, brand_id: b.brand_id, contact_id: c.contact_id || null, sponsor_campaign_id: camp.sponsor_campaign_id, owner_id: camp.owner_id };
      this.state.src.interactions.push(row); this.log(actor, 'log_interaction', `${b.brand_name} ${p.event_type}`); this.save(); return row;
    },
    setQualification(p, actor = 'user') {
      const C = E.clean(this.state); const b = C.brands.find((x) => x.brand_id === p.brand_id || x.brand_name.toLowerCase() === String(p.brand_name || '').toLowerCase());
      if (!b) throw new Error('Unknown brand'); if (!['unreviewed', 'engaged', 'qualified', 'unqualified', 'dormant'].includes(p.status)) throw new Error('Invalid status');
      const prev = C.qualification.filter((q) => q.brand_id === b.brand_id).sort((a, c) => (a.effective_at < c.effective_at ? -1 : 1)).slice(-1)[0] || {};
      const { ts } = this.editStamp(C.qualification, 'brand_id', b.brand_id);
      this.state.src.qualification.push({ brand_name: b.brand_name, qualification_status: p.status, reason: p.reason || 'Updated in SponsorOS.', source_campaign_name: prev.source_campaign_name || null, effective_at: ts, history_id: this.nextId('BQU'), brand_id: b.brand_id, sponsor_campaign_id: prev.sponsor_campaign_id || null });
      this.log(actor, 'set_qualification', `${b.brand_name} → ${p.status}`); this.save(); return { brand_id: b.brand_id, status: p.status, effective_at: ts };
    },
    logCollection(p, actor = 'user') {
      const o = E.clean(this.state).opportunities.find((x) => x.opportunity_id === p.opportunity_id); if (!o) throw new Error('No opportunity ' + p.opportunity_id);
      const amt = Number(p.amount_inr); if (!(amt > 0)) throw new Error('amount must be > 0');
      const row = { payment_id: this.nextId('PAYU'), opportunity_id: o.opportunity_id, brand_name: o.brand_name, kind: p.kind || 'payment', amount_inr: amt, due_at: p.due_at || null, paid_at: p.paid_at || (this.state.ui.asOf || '2025-04-20') + 'T16:00:00', source: actor };
      this.state.ext.collections.push(row); this.log(actor, 'log_collection', `${o.brand_name} ₹${amt}`); this.save(); return row;
    },
    updateCampaign(id, patch, actor = 'user') {
      const ops = this.state.ext.campaignOps; ops[id] = ops[id] || {};
      for (const k of ['status', 'budget_inr', 'notes']) if (patch[k] !== undefined) ops[id][k] = k === 'budget_inr' ? Number(patch[k]) : patch[k];
      if (patch.status && !['active', 'scale', 'change', 'paused', 'stopped'].includes(patch.status)) throw new Error('status must be active|scale|change|paused|stopped');
      this.log(actor, 'update_campaign', id + ' ' + JSON.stringify(patch)); this.save(); return { campaign_id: id, ...ops[id] };
    },
    setTargets(p, actor = 'user') {
      const ts = p.effective_at || (this.state.ui.asOf || '2025-04-20') + 'T09:00:00';
      const prev = E.clean(this.state).targets.filter((t) => t.effective_at <= ts).slice(-1)[0] || {};
      const row = { effective_at: ts, qualified_brands_goal: Number(p.qualified_brands_goal ?? prev.qualified_brands_goal), confirmed_partnerships_goal: Number(p.confirmed_partnerships_goal ?? prev.confirmed_partnerships_goal), target_version: p.target_version || 'Edited in SponsorOS' };
      this.state.src.targets.push(row); this.log(actor, 'set_targets', JSON.stringify(row)); this.save(); return row;
    },
    logDecision(p, actor = 'user') { const row = { decision_id: this.nextId('D'), at: new Date().toISOString().slice(0, 19), text: p.text, campaign_id: p.campaign_id || null, by: actor }; this.state.ext.decisions.unshift(row); this.log(actor, 'log_decision', p.text); this.save(); return row; },
    updatePlan(scenario, key, field, value) { const r = this.state.ext.plan.scenarios[scenario].find((x) => x.key === key); r[field] = Number(value); this.save(); },
    resetPlan() { this.state.ext.plan = JSON.parse(JSON.stringify(DEFAULT_PLAN)); this.save(); },
  };
  root.Store = Store; root.StoreDefaults = { DEFAULT_PLAN, simulateCollections };
})(typeof window !== 'undefined' ? window : globalThis);
