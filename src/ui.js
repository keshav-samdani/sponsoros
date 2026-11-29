/* =====================================================================
   SponsorOS UI (vanilla JS, no framework, no CDN).
   Every view re-renders from Store.state through Engine, so any edit
   (here, via import, or via the copilot) updates all analytics.
   ===================================================================== */
(function () {
  'use strict';
  const E = window.Engine, S = window.Store, CP = window.Copilot;
  const $ = (sel, el = document) => el.querySelector(sel);
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const inr = (n) => (n == null ? '—' : '₹' + Math.round(n).toLocaleString('en-IN'));
  const lakh = (n) => (n == null ? '—' : !n ? '₹0' : n >= 1e7 ? '₹' + (n / 1e7).toFixed(2) + ' Cr' : '₹' + (n / 1e5).toFixed(n >= 1e6 ? 1 : 2).replace(/\.?0+$/, '') + 'L');
  const pc = (x) => (x == null ? '—' : x + '%');
  const STAGE_LABEL = { prospecting: 'Prospecting', contacted: 'Contacted', proposal_sent: 'Proposal sent', negotiating: 'Negotiating', partner_confirmed: 'Confirmed', lost: 'Lost', withdrawn: 'Withdrawn' };
  const COLORS = ['var(--s1)', 'var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s6)', 'var(--s7)', 'var(--s8)'];
  const VIEWS = [
    ['overview', '◎', 'Overview'], ['campaigns', '▤', 'Campaigns'], ['pipeline', '⇶', 'Pipeline'], ['brands', '◇', 'Brands'],
    ['execution', '✓', 'Execution'], ['cash', '₹', 'Cash & collections'], ['plan', '↗', 'Plan 2027'], ['data', '⛁', 'Data & settings'],
  ];
  const ui = { view: localStorage.getItem('sponsoros.view') || 'overview', copilotOpen: localStorage.getItem('sponsoros.cp') !== '0', filters: {}, brandQuery: '', planScenario: 'base' };

  /* ---------------- tiny chart kit (SVG, hover tooltips) ---------------- */
  function lineChart({ series, labels, height = 220, yFmt = (v) => Math.round(v).toLocaleString('en-IN'), target, area }) {
    const W = 720, H = height, pl = 54, pr = 14, pt = 12, pb = 26;
    const all = series.flatMap((s) => s.values).concat(target ? target.values.filter((v) => v != null) : []);
    const raw = Math.max(1, ...all) * 1.05; const mag = 10 ** Math.floor(Math.log10(raw)); const max = [1, 1.2, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * mag).find((m) => m >= raw);
    const x = (i) => pl + (labels.length <= 1 ? 0 : (i * (W - pl - pr)) / (labels.length - 1));
    const y = (v) => pt + (H - pt - pb) * (1 - v / max);
    const ticks = 4; let g = '';
    for (let k = 0; k <= ticks; k++) { const v = (max * k) / ticks; g += `<line x1="${pl}" x2="${W - pr}" y1="${y(v)}" y2="${y(v)}" stroke="var(--line)" stroke-width="1"/><text x="${pl - 6}" y="${y(v) + 4}" text-anchor="end" font-size="10.5" fill="var(--text-3)">${esc(yFmt(v))}</text>`; }
    const step = Math.ceil(labels.length / 8);
    labels.forEach((l, i) => { if (i % step === 0) g += `<text x="${x(i)}" y="${H - 8}" text-anchor="middle" font-size="10.5" fill="var(--text-3)">${esc(l)}</text>`; });
    let paths = '';
    if (target) { const pts = target.values.map((v, i) => (v == null ? null : `${x(i)},${y(v)}`)).filter(Boolean); paths += `<polyline points="${pts.join(' ')}" fill="none" stroke="var(--text-3)" stroke-width="1.5" stroke-dasharray="4 4"/>`; }
    series.forEach((s, si) => {
      const pts = s.values.map((v, i) => `${x(i)},${y(v)}`).join(' ');
      if (area && si === 0) paths += `<polygon points="${x(0)},${y(0)} ${pts} ${x(s.values.length - 1)},${y(0)}" fill="${s.color}" opacity=".10"/>`;
      paths += `<polyline points="${pts}" fill="none" stroke="${s.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>`;
      const li = s.values.length - 1; paths += `<circle cx="${x(li)}" cy="${y(s.values[li])}" r="4" fill="${s.color}" stroke="#fff" stroke-width="2"/>`;
    });
    let hits = '';
    labels.forEach((l, i) => {
      const tip = `<b>${esc(l)}</b><br>` + series.map((s) => `${esc(s.name)}: <b>${esc(yFmt(s.values[i]))}</b>`).join('<br>') + (target && target.values[i] != null ? `<br>${esc(target.name)}: ${esc(yFmt(target.values[i]))}` : '');
      const w = (W - pl - pr) / Math.max(1, labels.length - 1);
      hits += `<rect x="${x(i) - w / 2}" y="${pt}" width="${w}" height="${H - pt - pb}" fill="transparent" data-tip="${esc(tip)}" data-cx="${x(i)}"/>`;
    });
    const legend = series.length > 1 || target ? `<div class="legend">${series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.name)}</span>`).join('')}${target ? `<span><i style="background:none;border-top:2px dashed var(--text-3);height:0;border-radius:0"></i>${esc(target.name)}</span>` : ''}</div>` : '';
    return `${legend}<svg viewBox="0 0 ${W} ${H}" width="100%" role="img" class="chart">${g}${paths}<line class="xh" x1="0" x2="0" y1="${pt}" y2="${H - pb}" stroke="var(--text-3)" stroke-width="1" opacity="0"/>${hits}</svg>`;
  }
  function hbars(rows, { fmt = (v) => v, max } = {}) {
    const m = max || Math.max(1, ...rows.map((r) => r.value));
    return `<div>${rows.map((r) => `<div data-tip="${esc(r.tip || `<b>${esc(r.label)}</b><br>${esc(fmt(r.value))}`)}" style="display:grid;grid-template-columns:minmax(120px,38%) 1fr 70px;gap:10px;align-items:center;margin:6px 0;font-size:12.5px">
      <div style="white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(r.label)}</div>
      <div style="background:var(--surface-2);border-radius:4px;height:16px"><div style="width:${Math.max(r.value ? 1.5 : 0, (r.value / m) * 100)}%;height:100%;background:${r.color || 'var(--s1)'};border-radius:0 4px 4px 0"></div></div>
      <div class="num" style="text-align:right;font-variant-numeric:tabular-nums">${esc(fmt(r.value))}</div></div>`).join('')}</div>`;
  }
  function funnelViz(steps) {
    const max = Math.max(...steps.map((s) => s.brands || 0));
    const ramp = ['#84b9f3', '#6aabf1', '#519ced', '#338ced', '#257de0', '#2370cd', '#1b64be', '#1757ac'];
    return steps.map((s, i) => `<div data-tip="<b>${esc(s.stage)}</b><br>${s.brands ?? '—'} brands${s.conv_from_prev_pct != null ? '<br>' + s.conv_from_prev_pct + '% of previous step' : ''}" style="display:grid;grid-template-columns:200px 1fr 90px;gap:10px;align-items:center;margin:5px 0;font-size:12.5px">
      <div>${esc(s.stage)}</div>
      <div style="height:20px;background:var(--surface-2);border-radius:4px"><div style="height:100%;width:${max ? ((s.brands || 0) / max) * 100 : 0}%;background:${ramp[i % ramp.length]};border-radius:0 4px 4px 0"></div></div>
      <div style="text-align:right;font-variant-numeric:tabular-nums"><b>${s.brands ?? '—'}</b> ${s.conv_from_prev_pct != null ? `<span class="muted small">${s.conv_from_prev_pct}%</span>` : ''}</div></div>`).join('');
  }
  const tipEl = () => $('#tip');
  document.addEventListener('mousemove', (e) => {
    const t = e.target.closest && e.target.closest('[data-tip]'); const tip = tipEl(); if (!tip) return;
    document.querySelectorAll('svg.chart .xh').forEach((l) => l.setAttribute('opacity', 0));
    if (!t) { tip.style.display = 'none'; return; }
    tip.innerHTML = t.getAttribute('data-tip'); tip.style.display = 'block';
    const x = Math.min(window.innerWidth - tip.offsetWidth - 12, e.clientX + 14); tip.style.left = x + 'px'; tip.style.top = (e.clientY + 14) + 'px';
    if (t.dataset.cx) { const xh = t.ownerSVGElement && t.ownerSVGElement.querySelector('.xh'); if (xh) { xh.setAttribute('x1', t.dataset.cx); xh.setAttribute('x2', t.dataset.cx); xh.setAttribute('opacity', 0.5); } }
  });

  /* ---------------- recommendation rules (decision support) ---------------- */
  function recommend(c) {
    if (c.opportunities >= 5 && c.confirmed === 0) return { k: 'stop', label: 'STOP / CHANGE', why: `${c.opportunities} opportunities, 0 confirmed (threshold: ≥5 opps with 0 wins)` };
    if (c.touches >= 50 && c.positive_reply_rate_pct != null && c.positive_reply_rate_pct < 8) return { k: 'change', label: 'CHANGE', why: `positive reply rate ${c.positive_reply_rate_pct}% < 8% on ${c.touches} touches` };
    if (c.opportunities >= 5 && c.opp_to_confirmed_pct >= 60) return { k: 'scale', label: 'SCALE', why: `${c.opp_to_confirmed_pct}% of opportunities confirmed (threshold ≥60%, n=${c.opportunities})` };
    if (c.opportunities < 5) return { k: 'keep', label: 'TEST MORE', why: `only ${c.opportunities} opportunities — too few to judge` };
    return { k: 'keep', label: 'KEEP', why: 'within normal range' };
  }

  /* ---------------- views ---------------- */
  function vOverview(st) {
    const asOf = st.ui.asOf; const o = E.overview(st, asOf); const f = E.funnel(st, asOf); const d = E.diagnostics(st, asOf);
    const ts = E.timeseries(st, asOf, 'confirmations', 'week'); const tsv = E.timeseries(st, asOf, 'confirmed_value', 'week'); const tsc = E.timeseries(st, asOf, 'cash_collected', 'week');
    const goal = o.confirmed_partnerships_goal;
    const n = ts.series.length; const evWeek = ts.series.findIndex((s) => s.period_start >= E.dayOf(o.event_starts_at)) ; const lastIdx = evWeek > 0 ? evWeek : n;
    const target = goal ? { name: `Goal pace (${goal} by event)`, values: ts.series.map((s, i) => (i <= lastIdx ? Math.round((goal * Math.min(i, lastIdx)) / Math.max(1, lastIdx)) : goal)) } : null;
    const kpi = (lbl, val, meta, prog, tag) => `<div class="card kpi"><div class="lbl">${lbl} ${tag || ''}</div><div class="val">${val}</div><div class="meta">${meta}</div>${prog != null ? `<div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, prog)}%;background:${prog >= 100 ? 'var(--good)' : 'var(--accent)'}"></div></div>` : ''}</div>`;
    const flagColor = (t) => (/0 confirmed|mismatch|overdue/i.test(t) ? 'var(--crit)' : /stalled|same stage|vs goal/i.test(t) ? 'var(--serious)' : 'var(--accent)');
    const W = d.warm_vs_cold;
    return `
    <div class="grid g6">
      ${kpi('Confirmed partnerships', o.confirmed_partnerships, goal ? `goal ${goal} · ${o.confirmed_goal_attainment_pct}% (${esc(o.target_version)})` : 'no goal set', goal ? o.confirmed_goal_attainment_pct : null, '<span class="tag src">source</span>')}
      ${kpi('Confirmed value', lakh(o.confirmed_value_inr), `cash ${lakh(o.confirmed_cash_value_inr)} · in-kind ${lakh(o.confirmed_in_kind_value_inr)}`, null, '<span class="tag src">source</span>')}
      ${kpi('Cash collected pre-event', lakh(o.cash_collected_before_event_inr_SIMULATED), `${o.confirmed_cash_value_inr ? Math.round((o.cash_collected_before_event_inr_SIMULATED / o.confirmed_cash_value_inr) * 100) : 0}% of confirmed cash`, o.confirmed_cash_value_inr ? (o.cash_collected_before_event_inr_SIMULATED / o.confirmed_cash_value_inr) * 100 : null, '<span class="tag sim">simulated</span>')}
      ${kpi('Qualified brands', o.qualified_brands, o.qualified_brands_goal ? `goal ${o.qualified_brands_goal} · ${o.qualified_goal_attainment_pct}%` : '', o.qualified_goal_attainment_pct, '<span class="tag src">source</span>')}
      ${kpi('Open pipeline', lakh(o.open_pipeline_proposed_inr), `${o.open_opportunities} open · weighted ${lakh(o.weighted_open_pipeline_inr)}`, null)}
      ${kpi(o.days_to_event > 0 ? 'Days to event' : 'Event status', o.days_to_event > 0 ? o.days_to_event : 'Done', `${esc(o.event)} · ${E.dayOf(o.event_starts_at)}`, null)}
    </div>
    <div class="grid g21" style="margin-top:14px">
      <div class="card"><h3>Confirmed partnerships vs goal pace</h3><p class="hint">Cumulative partner confirmations by week (first date each opportunity reached confirmed). Dashed line = straight-line pace to the current goal.</p>
        ${lineChart({ series: [{ name: 'Confirmed (cumulative)', color: 'var(--s1)', values: ts.series.map((s) => s.cumulative) }], labels: ts.series.map((s) => s.period_start.slice(5)), target, area: true })}</div>
      <div class="card"><h3>What needs attention</h3><p class="hint">Auto-diagnosis from current data. Turn any flag into a task.</p>
        ${d.flags.length ? d.flags.map((t, i) => `<div class="flag"><div class="ic" style="background:${flagColor(t)}">!</div><div class="txt">${esc(t)}<div class="row" style="margin-top:6px"><button class="btn sm" data-act="flag-task" data-i="${i}">+ Task</button><button class="btn sm ghost" data-act="ask" data-q="${esc('Explain this flag and what we should do: ' + t)}">Ask copilot</button></div></div></div>`).join('') : '<div class="empty">No flags. 🎉</div>'}</div>
    </div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Sponsor funnel (distinct brands)</h3><p class="hint">Reached → responded → met → qualified → opportunity → proposal → confirmed, as of ${esc(asOf)}.</p>${funnelViz(f.steps)}</div>
      <div class="card"><h3>Warm vs cold channels</h3><p class="hint">Warm = introductions + inbound form; cold = email, LinkedIn, revival.</p>
        <table class="t"><thead><tr><th></th><th class="num">Touches</th><th class="num">Opps</th><th class="num">Confirmed</th><th class="num">Value</th><th class="num">Open pipeline</th></tr></thead><tbody>
        <tr><td><b>Warm</b></td><td class="num">${W.warm.touches}</td><td class="num">${W.warm.opportunities}</td><td class="num">${W.warm.confirmed}</td><td class="num">${lakh(W.warm.confirmed_value_inr)}</td><td class="num">${lakh(W.warm.open_pipeline_inr)}</td></tr>
        <tr><td><b>Cold</b></td><td class="num">${W.cold.touches}</td><td class="num">${W.cold.opportunities}</td><td class="num">${W.cold.confirmed}</td><td class="num">${lakh(W.cold.confirmed_value_inr)}</td><td class="num">${lakh(W.cold.open_pipeline_inr)}</td></tr></tbody></table>
        <p class="small muted" style="margin-top:10px">Cold channels used <b>${W.cold_share_of_touches_pct ?? '—'}%</b> of outreach touches. Weakest funnel step: <b>${esc(d.weakest_funnel_step ? d.weakest_funnel_step.stage : '—')}</b> (${d.weakest_funnel_step ? d.weakest_funnel_step.conv_from_prev_pct + '%' : '—'}).</p>
        <div style="margin-top:8px">${lineChart({ series: [{ name: 'Confirmed value (cum.)', color: 'var(--s1)', values: tsv.series.map((s) => s.cumulative) }, { name: 'Cash collected (cum., simulated)', color: 'var(--s2)', values: tsc.series.map((s) => s.cumulative) }], labels: tsv.series.map((s) => s.period_start.slice(5)), height: 170, yFmt: lakh })}</div>
      </div>
    </div>`;
  }

  function vCampaigns(st) {
    const asOf = st.ui.asOf; const cm = E.campaignMetrics(st, asOf);
    const sel = ui.filters.campaign || cm[0].campaign_id; const f = E.funnel(st, asOf, sel); const t1 = E.timeseries(st, asOf, 'touches', 'week', sel); const t2 = E.timeseries(st, asOf, 'meetings_held', 'week', sel);
    const statusSel = (c) => `<select class="inline" data-act="camp-status" data-id="${c.campaign_id}">${['active', 'scale', 'change', 'paused', 'stopped'].map((s) => `<option ${s === c.status ? 'selected' : ''}>${s}</option>`).join('')}</select>`;
    return `
    <div class="card"><div class="row"><div><h3>Campaign scorecard</h3><p class="hint">Click a row to inspect. Status is your decision; the recommendation is rule-based from the thresholds in the strategy (≥5 opps & 0 wins → stop/change, ≥60% opp→confirmed → scale, &lt;8% positive replies on ≥50 touches → change). Budgets are <span class="tag asm">assumed</span> planning inputs — the dataset has no spend.</p></div></div>
    <div class="tablewrap"><table class="t"><thead><tr><th>Campaign</th><th>Type</th><th class="num">Touches</th><th class="num">Brands</th><th class="num">+ve reply %</th><th class="num">Meetings</th><th class="num">Qualified</th><th class="num">Opps</th><th class="num">Confirmed</th><th class="num">Opp→win</th><th class="num">Value</th><th class="num">Open pipe</th><th class="num">Budget ₹</th><th class="num">₹/win</th><th>Recommendation</th><th>Status</th><th></th></tr></thead><tbody>
    ${cm.map((c) => { const r = recommend(c); return `<tr data-act="camp-pick" data-id="${c.campaign_id}" style="cursor:pointer;${c.campaign_id === sel ? 'background:var(--accent-soft)' : ''}">
      <td style="min-width:170px"><b style="white-space:nowrap">${esc(c.campaign_name)}</b><div class="small muted" style="white-space:nowrap">${esc(c.channel)} · ${esc(c.owner_name)}</div></td><td><span class="tag ${c.channel_type === 'warm' ? 'good' : 'info'}">${c.channel_type}</span></td>
      <td class="num">${c.touches}</td><td class="num">${c.brands_reached}</td><td class="num">${pc(c.positive_reply_rate_pct)}</td><td class="num">${c.meetings_held}</td><td class="num">${c.qualified_brands}</td><td class="num">${c.opportunities}</td><td class="num"><b>${c.confirmed}</b></td><td class="num">${pc(c.opp_to_confirmed_pct)}</td><td class="num">${lakh(c.confirmed_value_inr)}</td><td class="num">${lakh(c.open_pipeline_inr)}</td>
      <td class="num"><input class="inline num" data-act="camp-budget" data-id="${c.campaign_id}" value="${c.budget_inr_ASSUMED ?? ''}" onclick="event.stopPropagation()"></td><td class="num">${c.cost_per_confirmed_inr_ASSUMED != null ? inr(c.cost_per_confirmed_inr_ASSUMED) : '—'}</td>
      <td><span class="rec ${r.k}" data-tip="${esc(r.why)}">${r.label}</span></td><td onclick="event.stopPropagation()">${statusSel(c)}</td>
      <td onclick="event.stopPropagation()"><button class="btn sm ghost" data-act="ask" data-q="${esc(`Should we scale, change or stop ${c.campaign_name} (${c.campaign_id})? Show the evidence.`)}">Ask</button></td></tr>`; }).join('')}
    </tbody></table></div></div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Funnel · ${esc(cm.find((c) => c.campaign_id === sel).campaign_name)}</h3><p class="hint">Brand-level; interactions attributed to this campaign; opportunities by originating campaign.</p>${funnelViz(f.steps.slice(1))}</div>
      <div class="card"><h3>Weekly activity · ${esc(cm.find((c) => c.campaign_id === sel).campaign_name)}</h3><p class="hint">Outreach touches and meetings held per week.</p>
        ${lineChart({ series: [{ name: 'Touches', color: 'var(--s1)', values: t1.series.map((s) => s.value) }, { name: 'Meetings held', color: 'var(--s2)', values: t2.series.map((s) => s.value) }], labels: t1.series.map((s) => s.period_start.slice(5)), height: 200 })}
        <div class="row" style="margin-top:8px"><button class="btn sm" data-act="new-task" data-campaign="${sel}">+ Task for this campaign</button><button class="btn sm" data-act="new-decision" data-campaign="${sel}">+ Log decision</button></div></div>
    </div>
    ${decisionsCard(st)}`;
  }
  function decisionsCard(st) {
    const d = st.ext.decisions || [];
    return `<div class="card" style="margin-top:14px"><h3>Decision log</h3><p class="hint">Scale / change / stop calls with reasoning, so the team can audit what changed and why.</p>${d.length ? `<table class="t"><tbody>${d.map((x) => `<tr><td class="small muted" style="width:150px">${esc(x.at.replace('T', ' '))}</td><td>${esc(x.text)}</td><td>${x.campaign_id ? `<span class="tag">${esc(x.campaign_id)}</span>` : ''}</td><td><span class="tag ${x.by === 'copilot' ? 'info' : ''}">${esc(x.by)}</span></td></tr>`).join('')}</tbody></table>` : '<div class="empty">No decisions logged yet.</div>'}</div>`;
  }

  function vPipeline(st) {
    const asOf = st.ui.asOf; const Sn = E.snapshot(st, asOf); const fc = E.forecast(st, asOf, Sn);
    const fl = ui.filters; let rows = Sn.opps.slice();
    if (fl.stage) rows = rows.filter((o) => (fl.stage === 'open' ? E.OPEN_STAGES.includes(o.stage) : o.stage === fl.stage));
    if (fl.camp) rows = rows.filter((o) => o.campaign_id === fl.camp);
    if (fl.owner) rows = rows.filter((o) => o.owner_name === fl.owner);
    if (fl.ind) rows = rows.filter((o) => o.industry === fl.ind);
    rows.sort((a, b) => E.STAGE_RANK[b.stage] - E.STAGE_RANK[a.stage] || b.proposed_value_inr - a.proposed_value_inr);
    const opt = (vals, cur) => vals.map((v) => `<option value="${esc(v[0])}" ${cur === v[0] ? 'selected' : ''}>${esc(v[1])}</option>`).join('');
    const byStage = E.STAGES.map((s) => ({ s, n: Sn.opps.filter((o) => o.stage === s).length, v: E.sum(Sn.opps.filter((o) => o.stage === s), (o) => (s === 'partner_confirmed' ? o.confirmed_value_inr : o.proposed_value_inr)) }));
    const fcIdx = new Map(fc.open.map((r) => [r.opportunity_id, r]));
    return `
    <div class="grid g6">${byStage.filter((b) => b.s !== 'withdrawn').map((b, i) => `<div class="card kpi" data-act="filter-stage" data-s="${b.s}" style="cursor:pointer;${fl.stage === b.s ? 'border-color:var(--accent)' : ''}"><div class="lbl">${STAGE_LABEL[b.s]}</div><div class="val">${b.n}</div><div class="meta">${lakh(b.v)}</div></div>`).join('')}</div>
    <div class="card" style="margin-top:14px">
      <div class="row"><h3>Opportunities</h3><span class="muted small">${rows.length} shown · edits append a new history version dated ${esc(asOf)}</span><div class="spacer"></div>
        <select class="inline" data-act="f" data-k="stage"><option value="">All stages</option><option value="open" ${fl.stage === 'open' ? 'selected' : ''}>Open only</option>${opt(E.STAGES.map((s) => [s, STAGE_LABEL[s]]), fl.stage)}</select>
        <select class="inline" data-act="f" data-k="camp"><option value="">All campaigns</option>${opt(Sn.C.campaigns.map((c) => [c.sponsor_campaign_id, c.campaign_name]), fl.camp)}</select>
        <select class="inline" data-act="f" data-k="owner"><option value="">All owners</option>${opt([...new Set(Sn.opps.map((o) => o.owner_name).filter(Boolean))].sort().map((x) => [x, x]), fl.owner)}</select>
        <select class="inline" data-act="f" data-k="ind"><option value="">All industries</option>${opt([...new Set(Sn.opps.map((o) => o.industry).filter(Boolean))].sort().map((x) => [x, x]), fl.ind)}</select>
        <button class="btn sm" data-act="new-opp">+ Opportunity</button></div>
      <div class="tablewrap" style="margin-top:10px"><table class="t"><thead><tr><th>Brand</th><th>Industry</th><th>Source campaign</th><th>Type</th><th>Owner</th><th>Stage</th><th class="num">Proposed ₹</th><th class="num">Confirmed ₹</th><th class="num">Days in stage</th><th class="num">Win prob.</th><th></th></tr></thead><tbody>
      ${rows.map((o) => { const f = fcIdx.get(o.opportunity_id); return `<tr><td><a href="#" data-act="brand" data-id="${o.brand_id}">${esc(o.brand_name)}</a><div class="small muted">${esc(o.opportunity_id)}</div></td><td>${esc(o.industry)}</td><td class="small">${esc(o.campaign_name)}</td><td><span class="tag">${esc(o.support_type)}</span></td><td class="small">${esc(o.owner_name)}</td>
        <td><select class="inline" data-act="opp-stage" data-id="${o.opportunity_id}">${E.STAGES.map((s) => `<option value="${s}" ${s === o.stage ? 'selected' : ''}>${STAGE_LABEL[s]}</option>`).join('')}</select></td>
        <td class="num"><input class="inline num" data-act="opp-val" data-id="${o.opportunity_id}" value="${o.proposed_value_inr}"></td><td class="num">${o.confirmed_value_inr ? inr(o.confirmed_value_inr) : '—'}</td>
        <td class="num ${o.days_in_stage >= 14 && E.OPEN_STAGES.includes(o.stage) ? 'overdue' : ''}">${o.days_in_stage ?? '—'}</td><td class="num">${f ? Math.round(f.win_prob * 100) + '%' : ''}</td>
        <td><button class="btn sm ghost" data-act="new-task" data-opp="${o.opportunity_id}" data-brand="${o.brand_id}" data-title="${esc('Follow up: ' + o.brand_name)}">+ Task</button></td></tr>`; }).join('')}
      </tbody></table></div></div>
    <div class="card" style="margin-top:14px"><h3>Forecast logic</h3><p class="hint">${esc(fc.caveat)}</p>
      <div class="row small"><span>Weighted open pipeline: <b>${lakh(fc.weighted_open_inr)}</b></span><span>·</span><span>Projected confirmed value: <b>${lakh(fc.projected_confirmed_value_inr)}</b></span>${fc.event_over ? '<span class="tag warn">event has started — open deals excluded</span>' : ''}</div>
      <table class="t" style="margin-top:8px;max-width:640px"><thead><tr><th>Stage reached</th><th class="num">Warm win rate</th><th class="num">n</th><th class="num">Cold win rate</th><th class="num">n</th></tr></thead><tbody>${E.OPEN_STAGES.map((s) => { const w = fc.stage_probabilities.warm[s], c = fc.stage_probabilities.cold[s]; return `<tr><td>${STAGE_LABEL[s]}</td><td class="num">${w.p == null ? '—' : Math.round(w.p * 100) + '%'}</td><td class="num">${w.n}</td><td class="num">${c.p == null ? '—' : Math.round(c.p * 100) + '%'}</td><td class="num">${c.n}</td></tr>`; }).join('')}</tbody></table></div>`;
  }

  function vBrands(st) {
    const Sn = E.snapshot(st, st.ui.asOf); const q = ui.brandQuery.toLowerCase(); const fs = ui.filters.qual || '';
    let rows = Sn.brands.map((b) => ({ ...b, q: (Sn.qualLatest.get(b.brand_id) || {}).qualification_status || 'none', opps: Sn.opps.filter((o) => o.brand_id === b.brand_id), touches: Sn.inter.filter((i) => i.brand_id === b.brand_id && E.ROOT_TOUCH.includes(i.event_type)).length, last: Sn.inter.filter((i) => i.brand_id === b.brand_id).map((i) => i.occurred_at).sort().slice(-1)[0] }));
    if (q) rows = rows.filter((r) => r.brand_name.toLowerCase().includes(q) || (r.industry || '').toLowerCase().includes(q) || (r.owner_name || '').toLowerCase().includes(q));
    if (fs) rows = rows.filter((r) => r.q === fs);
    const qc = {}; Sn.brands.forEach((b) => { const k = (Sn.qualLatest.get(b.brand_id) || {}).qualification_status || 'none'; qc[k] = (qc[k] || 0) + 1; });
    const qtag = (s) => `<span class="tag ${s === 'qualified' ? 'good' : s === 'unqualified' ? 'bad' : s === 'dormant' ? 'warn' : s === 'engaged' ? 'info' : ''}">${esc(s)}</span>`;
    return `<div class="card"><div class="row"><h3>Brands</h3><span class="muted small">${rows.length} of ${Sn.brands.length}</span><div class="spacer"></div>
      ${['', 'qualified', 'engaged', 'dormant', 'unqualified', 'unreviewed'].map((s) => `<button class="chipbtn ${fs === s ? 'pill-on' : ''}" data-act="qual-f" data-s="${s}">${s || 'all'} ${s ? '(' + (qc[s] || 0) + ')' : ''}</button>`).join('')}
      <input class="inline" style="width:200px" placeholder="Search brand / industry / owner" data-act="brand-q" value="${esc(ui.brandQuery)}"><button class="btn sm" data-act="new-brand">+ Brand</button></div>
      <div class="tablewrap" style="margin-top:10px"><table class="t"><thead><tr><th>Brand</th><th>Industry</th><th>Owner</th><th>Qualification</th><th class="num">Touches</th><th>Last activity</th><th>Opportunity</th></tr></thead><tbody>
      ${rows.sort((a, b) => (b.last || '').localeCompare(a.last || '')).map((r) => `<tr data-act="brand" data-id="${r.brand_id}" style="cursor:pointer"><td><b>${esc(r.brand_name)}</b> <span class="small muted">${r.brand_id}</span></td><td>${esc(r.industry)}</td><td class="small">${esc(r.owner_name)}</td><td>${qtag(r.q)}</td><td class="num">${r.touches}</td><td class="small muted">${r.last ? esc(r.last.slice(0, 10)) : '—'}</td><td class="small">${r.opps.map((o) => STAGE_LABEL[o.stage] + ' · ' + lakh(o.stage === 'partner_confirmed' ? o.confirmed_value_inr : o.proposed_value_inr)).join(', ') || '—'}</td></tr>`).join('')}
      </tbody></table></div></div>`;
  }
  function brandDrawer(st, id) {
    const d = E.brandDetail(st, st.ui.asOf, id);
    if (d.error) return `<div class="drawer" data-act="close-drawer"><div class="panel" onclick="event.stopPropagation()"><p>${esc(d.error)}</p></div></div>`;
    const b = d.brand; const camps = E.clean(st).campaigns;
    return `<div class="drawer" data-act="close-drawer"><div class="panel" onclick="event.stopPropagation()">
      <div class="row"><h2 style="margin:0">${esc(b.brand_name)}</h2><span class="tag">${esc(b.industry)}</span><span class="tag">${b.brand_id}</span><div class="spacer"></div><button class="btn sm" data-act="close-drawer">Close</button></div>
      <p class="muted small">Owner ${esc(b.owner_name)} · added ${esc((b.created_at || '').slice(0, 10))} · as of ${esc(d.as_of)}</p>
      <div class="grid g2"><div><div class="section-title" style="margin-top:4px">Qualification</div>
        <div class="row"><b>${esc(d.qualification_current ? d.qualification_current.qualification_status : 'none')}</b>
        <select class="inline" data-act="set-qual" data-id="${b.brand_id}"><option value="">change…</option>${['unreviewed', 'engaged', 'qualified', 'unqualified', 'dormant'].map((s) => `<option>${s}</option>`).join('')}</select></div>
        <div class="small muted">${esc(d.qualification_current ? d.qualification_current.reason : '')}</div></div>
        <div><div class="section-title" style="margin-top:4px">Contacts</div>${d.contacts.map((c) => `<div class="small">${esc(c.contact_name)} — <span class="muted">${esc(c.job_title)}</span></div>`).join('') || '<div class="small muted">none</div>'}</div></div>
      <div class="section-title">Opportunities</div>
      ${d.opportunities.map((o) => `<div class="card" style="padding:10px 12px;margin-bottom:8px"><div class="row"><b>${esc(o.opportunity_name)}</b><span class="tag">${STAGE_LABEL[o.stage]}</span><span class="tag">${esc(o.support_type)}</span><div class="spacer"></div><span>${lakh(o.stage === 'partner_confirmed' ? o.confirmed_value_inr : o.proposed_value_inr)}</span></div><div class="small muted">Source: ${esc(o.campaign_name)} · owner ${esc(o.owner_name)}</div></div>`).join('') || `<div class="small muted">No opportunity yet. <button class="btn sm" data-act="new-opp" data-brand="${b.brand_id}">+ Create</button></div>`}
      ${d.activations.length ? `<div class="section-title">Activations</div>${d.activations.map((a) => `<div class="small">Linked to attendee campaign <b>${esc(a.attendee_campaign_name)}</b> on ${esc(a.linked_at.slice(0, 10))} <span class="muted">(association, not proven uplift)</span></div>`).join('')}` : ''}
      <div class="section-title">Log activity</div>
      <div class="row"><select class="inline" id="li-ev">${E.ROOT_TOUCH.concat(['replied', 'meeting_booked', 'meeting_held', 'opt_out']).map((e) => `<option>${e}</option>`).join('')}</select>
        <select class="inline" id="li-out"><option value="">default outcome</option><option>positive</option><option>neutral</option><option>not_interested</option></select>
        <select class="inline" id="li-camp">${camps.map((c) => `<option value="${c.sponsor_campaign_id}">${esc(c.campaign_name)}</option>`).join('')}</select>
        <button class="btn sm primary" data-act="log-int" data-id="${b.brand_id}">Log</button>
        <button class="btn sm" data-act="new-task" data-brand="${b.brand_id}" data-title="${esc('Next step: ' + b.brand_name)}">+ Task</button></div>
      <div class="section-title">Timeline</div>
      <div class="timeline">${d.interactions.concat(d.qualification_history.map((q) => ({ at: q.at, event: 'qualification → ' + q.status, campaign: q.campaign, q: true }))).concat(d.opportunities.length ? (E.opportunityDetail(st, st.ui.asOf, d.opportunities[0].opportunity_id).history || []).map((h) => ({ at: h.at, event: 'stage → ' + h.stage + ' (' + lakh(h.proposed) + ')', stage: h.stage })) : []).sort((a, b) => (a.at < b.at ? 1 : -1)).map((e) => `<div class="ev ${e.stage === 'partner_confirmed' || e.outcome === 'positive' ? 'win' : e.stage === 'lost' || e.outcome === 'not_interested' || e.event === 'opt_out' ? 'bad' : ''}"><span class="muted small">${esc(e.at.replace('T', ' ').slice(0, 16))}</span> · <b>${esc(e.event)}</b>${e.outcome ? ' · ' + esc(e.outcome) : ''}${e.contact ? ' · ' + esc(e.contact) : ''} ${e.campaign ? `<span class="muted small">(${esc(e.campaign)})</span>` : ''}</div>`).join('')}</div>
    </div></div>`;
  }

  function vExecution(st) {
    const tasks = st.ext.tasks || []; const today = st.ui.asOf;
    const cols = [['open', 'Open'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done']];
    const camps = E.clean(st).campaigns; const cname = (id) => (camps.find((c) => c.sponsor_campaign_id === id) || {}).campaign_name;
    const owners = [...new Set(tasks.map((t) => t.owner_name))];
    const fo = ui.filters.towner || '';
    const shown = tasks.filter((t) => !fo || t.owner_name === fo);
    const overdue = tasks.filter((t) => t.status !== 'done' && t.due_date && t.due_date < today).length;
    return `<div class="row" style="margin-bottom:12px"><h3 style="margin:0">Tasks</h3><span class="muted small">${tasks.length} total · ${overdue} overdue as of ${esc(today)}</span><div class="spacer"></div>
      <select class="inline" data-act="f" data-k="towner"><option value="">All owners</option>${owners.map((o) => `<option ${fo === o ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select><button class="btn primary sm" data-act="new-task">+ New task</button></div>
    <div class="kanban">${cols.map(([k, l]) => `<div class="col"><h4>${l}<span>${shown.filter((t) => t.status === k).length}</span></h4>${shown.filter((t) => t.status === k).sort((a, b) => (a.due_date || '9').localeCompare(b.due_date || '9')).map((t) => `<div class="tcard">
      <div class="tt">${esc(t.title)}</div>
      <div class="mt"><span>${esc(t.owner_name)}</span>·<span class="${t.status !== 'done' && t.due_date && t.due_date < today ? 'overdue' : ''}">due ${esc(t.due_date || '—')}</span><span class="tag ${t.priority === 'high' ? 'bad' : t.priority === 'low' ? '' : 'warn'}">${esc(t.priority)}</span>${t.campaign_id ? `<span class="tag">${esc(cname(t.campaign_id) || t.campaign_id)}</span>` : ''}${t.opportunity_id ? `<span class="tag">${esc(t.opportunity_id)}</span>` : ''}${t.created_by === 'copilot' ? '<span class="tag info">copilot</span>' : ''}</div>
      ${t.notes ? `<div class="small muted" style="margin-top:4px">${esc(t.notes)}</div>` : ''}
      <div class="row" style="margin-top:6px"><select class="inline" data-act="task-status" data-id="${t.task_id}">${cols.map(([s, sl]) => `<option value="${s}" ${s === t.status ? 'selected' : ''}>${sl}</option>`).join('')}</select><button class="btn sm ghost" data-act="edit-task" data-id="${t.task_id}">Edit</button><button class="btn sm ghost danger" data-act="del-task" data-id="${t.task_id}">✕</button></div></div>`).join('') || '<div class="empty small">—</div>'}</div>`).join('')}</div>
    ${decisionsCard(st)}
    <div class="card" style="margin-top:14px"><h3>Activity log</h3><p class="hint">Every change, by you or the copilot (after confirmation).</p>${st.ext.log.length ? `<div class="tablewrap" style="max-height:260px"><table class="t"><tbody>${st.ext.log.slice(0, 80).map((l) => `<tr><td class="small muted" style="width:160px">${esc(l.at.replace('T', ' ').slice(0, 19))}</td><td><span class="tag ${l.actor === 'copilot' ? 'info' : ''}">${esc(l.actor)}</span></td><td class="small"><b>${esc(l.action)}</b> ${esc(l.detail)}</td></tr>`).join('')}</tbody></table></div>` : '<div class="empty">Nothing yet.</div>'}</div>`;
  }

  function vCash(st) {
    const asOf = st.ui.asOf; const Sn = E.snapshot(st, asOf); const o = E.overview(st, asOf); const col = E.collectionsFor(st, Sn);
    const conf = Sn.opps.filter((x) => x.stage === 'partner_confirmed' && x.support_type === 'cash');
    const all = st.ext.collections || [];
    const rows = conf.map((x) => { const paid = col.byOpp.get(x.opportunity_id) || 0; const nextDue = all.filter((p) => p.opportunity_id === x.opportunity_id && p.paid_at > Sn.cut).map((p) => p.due_at).sort()[0]; return { ...x, paid, outstanding: x.confirmed_value_inr - paid, nextDue }; }).sort((a, b) => b.outstanding - a.outstanding);
    const ts = E.timeseries(st, asOf, 'cash_collected', 'week'); const tv = E.timeseries(st, asOf, 'confirmed_value', 'week');
    return `<div class="notice"><b>Simulated layer.</b> The source data has no bank receipts — "confirmed value" is a reported amount. To model the real goal (cash collected before the festival) this ledger simulates a 50% advance after signing and a 50% balance due 7 days before the event, with ~25% of balances arriving late. Replace these rows with real payments as they land; every metric updates.</div>
    <div class="grid g4" style="margin-top:14px">
      <div class="card kpi"><div class="lbl">Confirmed cash value <span class="tag src">source</span></div><div class="val">${lakh(o.confirmed_cash_value_inr)}</div><div class="meta">${conf.length} cash deals (in-kind excluded)</div></div>
      <div class="card kpi"><div class="lbl">Collected before event <span class="tag sim">simulated</span></div><div class="val">${lakh(o.cash_collected_before_event_inr_SIMULATED)}</div><div class="meta">${o.confirmed_cash_value_inr ? Math.round(o.cash_collected_before_event_inr_SIMULATED / o.confirmed_cash_value_inr * 100) : 0}% of confirmed cash</div></div>
      <div class="card kpi"><div class="lbl">Collected to date <span class="tag sim">simulated</span></div><div class="val">${lakh(o.cash_collected_inr_SIMULATED)}</div><div class="meta">as of ${esc(asOf)}</div></div>
      <div class="card kpi"><div class="lbl">Outstanding</div><div class="val">${lakh(E.sum(rows, (r) => r.outstanding))}</div><div class="meta">${rows.filter((r) => r.outstanding > 0).length} deals with balance due</div></div>
    </div>
    <div class="grid g12" style="margin-top:14px">
      <div class="card"><h3>Confirmed vs collected</h3><p class="hint">Cumulative ₹ by week.</p>${lineChart({ series: [{ name: 'Confirmed value', color: 'var(--s1)', values: tv.series.map((s) => s.cumulative) }, { name: 'Cash collected (sim.)', color: 'var(--s2)', values: ts.series.map((s) => s.cumulative) }], labels: ts.series.map((s) => s.period_start.slice(5)), height: 220, yFmt: lakh })}</div>
      <div class="card"><div class="row"><h3>Receivables by deal</h3><div class="spacer"></div><button class="btn sm" data-act="new-pay">+ Record payment</button></div>
        <div class="tablewrap" style="margin-top:8px;max-height:330px"><table class="t"><thead><tr><th>Brand</th><th>Owner</th><th class="num">Confirmed</th><th class="num">Collected</th><th class="num">Outstanding</th><th>Next due</th><th></th></tr></thead><tbody>
        ${rows.map((r) => `<tr><td>${esc(r.brand_name)}</td><td class="small">${esc(r.owner_name)}</td><td class="num">${inr(r.confirmed_value_inr)}</td><td class="num">${inr(r.paid)}</td><td class="num ${r.outstanding > 0 ? 'overdue' : ''}">${inr(r.outstanding)}</td><td class="small">${esc((r.nextDue || '').slice(0, 10)) || '—'}</td><td>${r.outstanding > 0 ? `<button class="btn sm ghost" data-act="new-task" data-opp="${r.opportunity_id}" data-brand="${r.brand_id}" data-title="${esc('Collect balance: ' + r.brand_name + ' (' + inr(r.outstanding) + ')')}">+ Chase</button>` : ''}</td></tr>`).join('')}
        </tbody></table></div></div>
    </div>`;
  }

  function vPlan(st) {
    const p = st.ext.plan; const sc = ui.planScenario; const m = E.planModel({ channels: p.scenarios[sc] }); const other = E.planModel({ channels: p.scenarios[sc === 'base' ? 'stretch' : 'base'] });
    const invFace = E.sum(p.inventory, (r) => r.slots * r.price_inr); const invSlots = E.sum(p.inventory, (r) => r.slots);
    const cell = (r, f, pct) => `<input class="inline num" style="width:${pct ? 50 : 84}px" data-act="plan" data-sc="${sc}" data-k="${r.key}" data-f="${f}" value="${pct ? Math.round(r[f] * 100) : r[f]}">${pct ? '%' : ''}`;
    // weekly pacing (10 weeks) — S-curve weights: deals close later, cash lags ~2 weeks
    const w = [0.02, 0.04, 0.07, 0.1, 0.12, 0.14, 0.15, 0.14, 0.12, 0.1]; let cc = 0, cash = 0; const lag = [0, 0].concat(w.slice(0, 8));
    const labels = w.map((_, i) => 'W' + (i + 1)); const confCum = w.map((x) => (cc += x * m.total_confirmed_inr)); const cashCum = lag.map((x, i) => (cash += (x * m.total_cash_inr) / E.sum(lag)));
    return `<div class="notice"><b>Plan assumptions, not source data.</b> This is the forward model behind the strategy deck: a 10-week sponsorship sprint for CampusFest Mumbai 2027. Every rate is editable; the "evidence" column ties it back to what happened in the 2025 data. Change a cell and the totals, pacing and copilot answers update.</div>
    <div class="row" style="margin:14px 0 10px"><button class="chipbtn ${sc === 'base' ? 'pill-on' : ''}" data-act="plan-sc" data-s="base">Base case</button><button class="chipbtn ${sc === 'stretch' ? 'pill-on' : ''}" data-act="plan-sc" data-s="stretch">Stretch</button><div class="spacer"></div><button class="btn sm ghost" data-act="plan-reset">Reset plan</button></div>
    <div class="grid g4">
      <div class="card kpi"><div class="lbl">Cash collected pre-fest (${sc})</div><div class="val">${lakh(m.total_cash_inr)}</div><div class="meta">${sc === 'base' ? 'stretch' : 'base'}: ${lakh(other.total_cash_inr)} · 2025 actual confirmed cash: ₹20L</div></div>
      <div class="card kpi"><div class="lbl">Confirmed value</div><div class="val">${lakh(m.total_confirmed_inr)}</div><div class="meta">${m.total_signed} deals · avg ${lakh(m.total_confirmed_inr / Math.max(1, m.total_signed))}</div></div>
      <div class="card kpi"><div class="lbl">Prospects → meetings</div><div class="val">${m.total_prospects} → ${m.total_meetings}</div><div class="meta">≈ ${Math.round(m.total_meetings / 10 / 3 * 10) / 10} meetings / owner / week (3 owners, 10 weeks)</div></div>
      <div class="card kpi"><div class="lbl">Inventory headroom</div><div class="val">${Math.round((m.total_confirmed_inr / invFace) * 100)}%</div><div class="meta">of ${lakh(invFace)} face value · ${Math.round(m.total_signed)} of ${invSlots} slots</div><div class="bar-track"><div class="bar-fill" style="width:${Math.min(100, (m.total_confirmed_inr / invFace) * 100)}%"></div></div></div>
    </div>
    <div class="card" style="margin-top:14px"><h3>Channel funnel model · ${sc}</h3><p class="hint">prospects × conversation% × proposal% × sign% = signed deals; × avg deal = confirmed ₹; × collect% = cash before festival.</p>
    <div class="tablewrap"><table class="t"><thead><tr><th>Channel</th><th class="num">Prospects</th><th class="num">→ Conv.</th><th class="num">→ Proposal</th><th class="num">→ Signed</th><th class="num">Avg deal ₹</th><th class="num">Collect</th><th class="num">Signed</th><th class="num">Confirmed</th><th class="num">Cash</th><th>2025 evidence</th></tr></thead><tbody>
    ${m.rows.map((r) => `<tr><td style="min-width:150px"><b>${esc(r.name)}</b></td><td class="num">${cell(r, 'prospects')}</td><td class="num">${cell(r, 'p_conv', 1)}</td><td class="num">${cell(r, 'p_prop', 1)}</td><td class="num">${cell(r, 'p_sign', 1)}</td><td class="num">${cell(r, 'avg_deal_inr')}</td><td class="num">${cell(r, 'collect_pct', 1)}</td><td class="num">${r.signed}</td><td class="num">${lakh(r.confirmed_inr)}</td><td class="num"><b>${lakh(r.cash_inr)}</b></td><td class="small muted" style="min-width:220px">${esc(r.evidence)}</td></tr>`).join('')}
    <tr><td><b>Total</b></td><td class="num"><b>${m.total_prospects}</b></td><td class="num">${m.total_meetings}</td><td></td><td></td><td></td><td></td><td class="num"><b>${m.total_signed}</b></td><td class="num"><b>${lakh(m.total_confirmed_inr)}</b></td><td class="num"><b>${lakh(m.total_cash_inr)}</b></td><td></td></tr></tbody></table></div></div>
    <div class="grid g2" style="margin-top:14px">
      <div class="card"><h3>Weekly pacing targets</h3><p class="hint">What "on track" looks like each week. Confirmations follow a back-loaded curve; cash lags ~2 weeks (advance on signing). Below 80% of pace for 2 weeks in a row → reallocate owners.</p>${lineChart({ series: [{ name: 'Confirmed ₹ (cum.)', color: 'var(--s1)', values: confCum }, { name: 'Cash ₹ (cum.)', color: 'var(--s2)', values: cashCum }], labels, height: 200, yFmt: lakh })}</div>
      <div class="card"><h3>Sponsorship inventory (capacity constraint)</h3><p class="hint">What we can actually sell. Caps the stretch case.</p><table class="t"><thead><tr><th>Tier</th><th class="num">Slots</th><th class="num">Price</th><th class="num">Face value</th></tr></thead><tbody>${p.inventory.map((r) => `<tr><td>${esc(r.tier)}</td><td class="num">${r.slots}</td><td class="num">${lakh(r.price_inr)}</td><td class="num">${lakh(r.slots * r.price_inr)}</td></tr>`).join('')}<tr><td><b>Total</b></td><td class="num"><b>${invSlots}</b></td><td></td><td class="num"><b>${lakh(invFace)}</b></td></tr></tbody></table></div>
    </div>`;
  }

  function vData(st) {
    const C = E.clean(st); const dd = E.dataDictionary(st); const c = CP.cfg();
    return `<div class="grid g2">
      <div class="card"><h3>Dataset</h3><p class="hint">The app runs on the original Sponsor dataset. Import a modified copy of the same workbook (.xlsx) or a JSON export to test changed data.</p>
        <table class="t"><tbody><tr><td>Loaded</td><td><b>${esc(st.meta.dataset)}</b></td></tr><tr><td>Event</td><td>${esc(C.event.event_name)} · ${esc(C.event.event_starts_at)} → ${esc(C.event.event_ends_at)}</td></tr>
        <tr><td>Rows</td><td>${C.brands.length} brands · ${C.contacts.length} contacts · ${C.interactions.length} interactions · ${C.opportunities.length} opportunities · ${C.oppHistory.length} opp versions</td></tr>
        <tr><td>Duplicates removed</td><td>${Object.entries(C.dupCounts).map(([k, v]) => `${k}: ${v}`).join(' · ')}</td></tr></tbody></table>
        <div class="row" style="margin-top:12px"><label class="btn sm">Import .xlsx / .json<input type="file" accept=".xlsx,.json" data-act="import" style="display:none"></label><button class="btn sm" data-act="export">Export JSON</button><button class="btn sm danger" data-act="reset">Reset to original data</button></div></div>
      <div class="card"><h3>Targets</h3><p class="hint">Targets are versioned like the source. Adding a version effective on the selected date updates goal attainment everywhere.</p>
        <table class="t"><thead><tr><th>Effective</th><th>Version</th><th class="num">Qualified goal</th><th class="num">Confirmed goal</th></tr></thead><tbody>${C.targets.map((t) => `<tr><td class="small">${esc(t.effective_at)}</td><td>${esc(t.target_version)}</td><td class="num">${t.qualified_brands_goal}</td><td class="num">${t.confirmed_partnerships_goal}</td></tr>`).join('')}</tbody></table>
        <div class="row" style="margin-top:10px"><input class="inline num" id="tg-q" placeholder="qualified"><input class="inline num" id="tg-c" placeholder="confirmed"><button class="btn sm" data-act="set-target">Add version @ ${esc(st.ui.asOf)}</button></div></div>
      <div class="card"><h3>AI copilot connection</h3><p class="hint">Deployed on Vercel with <code>GEMINI_API_KEY</code> set, the copilot works with no setup through <code>/api/chat</code>. Otherwise paste a key here; it's stored only in this browser.</p>
        <div class="form"><label>Provider<select id="ai-p"><option value="auto" ${c.provider === 'auto' ? 'selected' : ''}>Auto (server proxy, else Gemini key below)</option><option value="gemini" ${c.provider === 'gemini' ? 'selected' : ''}>Google Gemini (direct)</option><option value="openai" ${c.provider === 'openai' ? 'selected' : ''}>OpenAI-compatible (OpenAI / Groq / OpenRouter)</option></select></label>
        <label>Model <input id="ai-m" value="${esc(c.model)}" placeholder="gemini-flash-latest · gpt-4o-mini · llama-3.3-70b-versatile"></label>
        <label>API key <input id="ai-k" type="password" value="${esc(c.apiKey)}" placeholder="AIza… or sk-…"></label>
        <label>Base URL (OpenAI-compatible only) <input id="ai-b" value="${esc(c.baseUrl)}"></label>
        <div class="row"><button class="btn primary sm" data-act="ai-save">Save</button><span class="small muted" id="ai-status"></span></div></div></div>
      <div class="card"><h3>What the data cannot tell us</h3><p class="hint">The copilot checks this list before answering, and says so instead of guessing.</p><ul class="small">${dd.NOT_IN_SOURCE_DATA.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
        <p class="small"><span class="tag src">source</span> from the dataset &nbsp; <span class="tag sim">simulated</span> collections ledger &nbsp; <span class="tag asm">assumed</span> budgets & plan</p></div>
    </div>`;
  }

  /* ---------------- copilot panel ---------------- */
  const SUGGEST = [
    'Why did we miss the confirmed-partnership goal?',
    'Which campaign should we stop, and which should we scale?',
    'Where is the biggest bottleneck in the funnel?',
    'How much cash have we actually collected vs confirmed?',
    'Create a task to resolve the biggest stalled deal',
    'Why did we lose Daybreak Collective?',
  ];
  function renderCopilotShell() {
    const el = $('#copilot'); el.className = 'copilot' + (ui.copilotOpen ? '' : ' closed');
    el.innerHTML = `<div class="cp-head"><span class="dot" id="cp-dot"></span><b>Growth Copilot</b><span class="small muted" id="cp-prov"></span><div class="spacer"></div><button class="btn sm ghost" data-act="cp-clear" title="New conversation">↺</button><button class="btn sm ghost" data-act="cp-toggle">✕</button></div>
      <div class="cp-body" id="cp-body"><div class="msg bot"><p>I answer from the live campaign data (snapshot <b id="cp-asof">${esc(S.state.ui.asOf)}</b>) through tools you can inspect, flag what's simulated or assumed, and draft tasks and decisions for you to confirm.</p><p class="small muted">Try a question below, then a follow-up.</p></div></div>
      <div class="cp-suggest" id="cp-suggest">${SUGGEST.map((q) => `<button data-act="ask" data-q="${esc(q)}">${esc(q)}</button>`).join('')}</div>
      <div class="cp-input"><textarea id="cp-in" placeholder="Ask about performance, diagnose a drop, or ask for an action…"></textarea><button class="btn primary" data-act="cp-send">Send</button></div>`;
    CP.resolveProvider().then((p) => { $('#cp-dot').classList.toggle('on', !!p); $('#cp-prov').textContent = p ? (p.kind === 'gemini-proxy' ? 'Gemini · server' : p.kind === 'gemini-direct' ? 'Gemini · key' : 'OpenAI-compat') + ' · ' + p.model : 'not connected'; });
  }
  function md(t) {
    let s = esc(t || '');
    // tables
    s = s.replace(/((?:^\|.*\|\s*$\n?)+)/gm, (blk) => { const lines = blk.trim().split('\n').filter((l) => !/^\|\s*:?-+/.test(l)); return '<table>' + lines.map((l, i) => '<tr>' + l.replace(/^\||\|$/g, '').split('|').map((c) => (i ? `<td>${c.trim()}</td>` : `<th>${c.trim()}</th>`)).join('') + '</tr>').join('') + '</table>'; });
    s = s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>').replace(/^#{1,4} (.*)$/gm, '<b>$1</b>');
    s = s.replace(/((?:^\s*[-*•] .*(?:\n|$))+)/gm, (b) => '<ul>' + b.trim().split('\n').map((l) => '<li>' + l.replace(/^\s*[-*•] /, '') + '</li>').join('') + '</ul>');
    s = s.replace(/((?:^\s*\d+\. .*(?:\n|$))+)/gm, (b) => '<ol>' + b.trim().split('\n').map((l) => '<li>' + l.replace(/^\s*\d+\. /, '') + '</li>').join('') + '</ol>');
    return s.split(/\n{2,}/).map((p) => (/^<(ul|ol|table)/.test(p) ? p : `<p>${p.replace(/\n/g, '<br>')}</p>`)).join('');
  }
  function cpAppend(html) { const b = $('#cp-body'); b.insertAdjacentHTML('beforeend', html); b.scrollTop = b.scrollHeight; }
  const ACTION_LABEL = { create_task: 'Create task', update_task: 'Update task', update_opportunity: 'Update opportunity', update_campaign: 'Update campaign', log_decision: 'Log decision' };
  async function ask(q) {
    if (!q || CP.busy) return;
    if (!ui.copilotOpen) { ui.copilotOpen = true; localStorage.setItem('sponsoros.cp', '1'); renderCopilotShell(); }
    $('#cp-suggest') && ($('#cp-suggest').style.display = 'none');
    cpAppend(`<div class="msg user">${esc(q)}</div><div class="typing" id="cp-typing">Analysing…</div>`);
    CP.busy = true;
    try {
      await CP.ask(q, {
        onTool: (name, args, result) => { const a = Object.entries(args || {}).map(([k, v]) => k + '=' + (typeof v === 'object' ? JSON.stringify(v) : v)).join(', '); $('#cp-typing') && $('#cp-typing').insertAdjacentHTML('beforebegin', `<div class="toolchip" data-act="chip">🔧 ${esc(name)}(${esc(a)})<pre>${esc(JSON.stringify(result, null, 1).slice(0, 4000))}</pre></div>`); },
        onThought: (t) => { $('#cp-typing') && $('#cp-typing').insertAdjacentHTML('beforebegin', `<div class="msg bot">${md(t)}</div>`); },
        onProposal: (a) => { $('#cp-typing') && $('#cp-typing').insertAdjacentHTML('beforebegin', `<div class="proposal" id="pp-${a.id}"><div class="pt">Proposed action · ${esc(ACTION_LABEL[a.name] || a.name)}</div><pre>${esc(JSON.stringify(a.args, null, 1))}</pre><div class="row"><button class="btn primary sm" data-act="cp-confirm" data-id="${a.id}">Confirm</button><button class="btn sm" data-act="cp-cancel" data-id="${a.id}">Cancel</button></div></div>`); },
        onAnswer: (t) => { $('#cp-typing') && $('#cp-typing').remove(); cpAppend(`<div class="msg bot">${md(t)}</div>`); },
      });
    } catch (e) {
      $('#cp-typing') && $('#cp-typing').remove();
      CP.history = CP.history.filter((m, i, a) => !(i === a.length - 1 && m.role === 'user'));
      if (e.message === 'NO_PROVIDER') cpAppend(`<div class="notice">The copilot needs a model. Deploy with <code>GEMINI_API_KEY</code> (see README), or add a free Gemini key under <a href="#" data-act="go" data-v="data">Data & settings</a>.</div>`);
      else cpAppend(`<div class="notice">${/demand|overload|unavailable|quota|rate|429|503/i.test(e.message) ? 'Google\'s Gemini model is busy right now (free tier). This is temporary.' : 'Model error: ' + esc(e.message)} <button class="btn sm" data-act="ask" data-q="${esc(q)}">Retry</button></div>`);
    } finally { CP.busy = false; }
  }

  /* ---------------- modals ---------------- */
  function modal(html) { closeModal(); document.body.insertAdjacentHTML('beforeend', `<div class="modal" id="modal" data-act="close-modal"><div class="box" onclick="event.stopPropagation()">${html}</div></div>`); }
  function closeModal() { const m = $('#modal'); if (m) m.remove(); }
  function taskModal(preset = {}, editId) {
    const st = S.state; const camps = E.clean(st).campaigns; const t = editId ? st.ext.tasks.find((x) => x.task_id === editId) : preset;
    const owners = [...new Set(E.clean(st).campaigns.map((c) => c.owner_name).concat(st.ext.tasks.map((x) => x.owner_name)).concat(['Meera Iyer']))];
    modal(`<h3 style="margin-top:0">${editId ? 'Edit task' : 'New task'}</h3><div class="form">
      <label>Title<input id="t-title" value="${esc(t.title || '')}"></label>
      <div class="grid g2"><label>Owner<input id="t-owner" list="ownerlist" value="${esc(t.owner_name || owners[0])}"><datalist id="ownerlist">${owners.map((o) => `<option>${esc(o)}</option>`).join('')}</datalist></label><label>Due<input id="t-due" type="date" value="${esc(t.due_date || st.ui.asOf)}"></label></div>
      <div class="grid g2"><label>Priority<select id="t-pri">${['high', 'medium', 'low'].map((p) => `<option ${p === (t.priority || 'medium') ? 'selected' : ''}>${p}</option>`).join('')}</select></label><label>Campaign<select id="t-camp"><option value="">—</option>${camps.map((c) => `<option value="${c.sponsor_campaign_id}" ${c.sponsor_campaign_id === t.campaign_id ? 'selected' : ''}>${esc(c.campaign_name)}</option>`).join('')}</select></label></div>
      <label>Notes<textarea id="t-notes" rows="3">${esc(t.notes || '')}</textarea></label>
      <div class="row"><div class="spacer"></div><button class="btn" data-act="close-modal">Cancel</button><button class="btn primary" data-act="save-task" data-id="${editId || ''}" data-opp="${esc(t.opportunity_id || '')}" data-brand="${esc(t.brand_id || '')}">Save</button></div></div>`);
  }

  /* ---------------- render ---------------- */
  function render() {
    const st = S.state;
    $('#nav').innerHTML = VIEWS.map(([k, i, l]) => `<button class="${ui.view === k ? 'on' : ''}" data-act="go" data-v="${k}"><span class="ico">${i}</span>${l}</button>`).join('');
    const title = VIEWS.find((v) => v[0] === ui.view)[2];
    const C = E.clean(st);
    $('#top').innerHTML = `<div><h1>${esc(title)}</h1><div class="sub">${esc(C.event.event_name)} sponsorship · ${esc(st.meta.dataset)}</div></div><div class="grow"></div>
      <div class="asof">Snapshot as of <input type="date" data-act="asof" min="${E.dayOf(C.event.history_start)}" max="${E.dayOf(C.event.history_end)}" value="${esc(st.ui.asOf)}">
      <button class="chipbtn" data-act="asof-q" data-d="${E.dayOf(C.event.history_start)}">Start</button><button class="chipbtn" data-act="asof-q" data-d="2025-03-15">Mid</button><button class="chipbtn" data-act="asof-q" data-d="${E.dayOf(C.event.event_starts_at)}">Event</button><button class="chipbtn" data-act="asof-q" data-d="${E.dayOf(C.event.history_end)}">End</button></div>
      <button class="btn ${ui.copilotOpen ? '' : 'primary'}" data-act="cp-toggle">✦ Copilot</button>`;
    const v = { overview: vOverview, campaigns: vCampaigns, pipeline: vPipeline, brands: vBrands, execution: vExecution, cash: vCash, plan: vPlan, data: vData }[ui.view];
    const scroll = $('#content').scrollTop;
    try { $('#content').innerHTML = v(st); } catch (e) { console.error(e); $('#content').innerHTML = `<div class="notice">Render error: ${esc(e.message)}</div>`; }
    $('#content').scrollTop = scroll;
    if (ui.drawer) document.body.insertAdjacentHTML('beforeend', brandDrawer(st, ui.drawer));
    const a = $('#cp-asof'); if (a) a.textContent = st.ui.asOf;
  }
  function rerender() { document.querySelectorAll('.drawer').forEach((d) => d.remove()); render(); }

  /* ---------------- events ---------------- */
  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-act]'); if (!t) return;
    const act = t.dataset.act; const st = S.state;
    if (['SELECT', 'INPUT'].includes(t.tagName) && !['close-modal'].includes(act)) return;
    switch (act) {
      case 'go': e.preventDefault(); ui.view = t.dataset.v; localStorage.setItem('sponsoros.view', ui.view); ui.drawer = null; rerender(); break;
      case 'asof-q': S.setAsOf(t.dataset.d); break;
      case 'cp-toggle': ui.copilotOpen = !ui.copilotOpen; localStorage.setItem('sponsoros.cp', ui.copilotOpen ? '1' : '0'); renderCopilotShell(); render(); break;
      case 'cp-clear': CP.reset(); renderCopilotShell(); break;
      case 'cp-send': { const i = $('#cp-in'); const q = i.value.trim(); i.value = ''; ask(q); break; }
      case 'ask': ask(t.dataset.q); break;
      case 'chip': t.classList.toggle('open'); break;
      case 'cp-confirm': { try { const r = CP.confirm(t.dataset.id); $('#pp-' + t.dataset.id).innerHTML = `<div class="pt">✓ Done</div><div class="small">${esc(JSON.stringify(r).slice(0, 200))}</div>`; ask('(Action confirmed.) Briefly confirm what changed and what I should watch next.'); } catch (err) { $('#pp-' + t.dataset.id).insertAdjacentHTML('beforeend', `<div class="small overdue">${esc(err.message)}</div>`); } break; }
      case 'cp-cancel': CP.cancel(t.dataset.id); $('#pp-' + t.dataset.id).innerHTML = '<div class="small muted">Cancelled.</div>'; break;
      case 'flag-task': { const d = E.diagnostics(st, st.ui.asOf); taskModal({ title: 'Resolve: ' + d.flags[+t.dataset.i].slice(0, 90), priority: 'high', notes: d.flags[+t.dataset.i] }); break; }
      case 'new-task': taskModal({ campaign_id: t.dataset.campaign, opportunity_id: t.dataset.opp, brand_id: t.dataset.brand, title: t.dataset.title || '' }); break;
      case 'edit-task': taskModal({}, t.dataset.id); break;
      case 'del-task': if (confirm('Delete this task?')) S.deleteTask(t.dataset.id); break;
      case 'save-task': {
        const p = { title: $('#t-title').value.trim(), owner_name: $('#t-owner').value.trim(), due_date: $('#t-due').value, priority: $('#t-pri').value, campaign_id: $('#t-camp').value || null, notes: $('#t-notes').value, opportunity_id: t.dataset.opp || null, brand_id: t.dataset.brand || null };
        if (!p.title) { alert('Title required'); break; } closeModal(); if (t.dataset.id) S.updateTask(t.dataset.id, p); else S.addTask(p); break;
      }
      case 'new-decision': { const txt = prompt('Decision (what and why):'); if (txt) S.logDecision({ text: txt, campaign_id: t.dataset.campaign }); break; }
      case 'close-modal': if (e.target === t || t.tagName === 'BUTTON') closeModal(); break;
      case 'camp-pick': ui.filters.campaign = t.dataset.id; render(); break;
      case 'filter-stage': ui.filters.stage = ui.filters.stage === t.dataset.s ? '' : t.dataset.s; render(); break;
      case 'qual-f': ui.filters.qual = t.dataset.s; render(); break;
      case 'brand': e.preventDefault(); ui.drawer = t.dataset.id; rerender(); break;
      case 'close-drawer': if (e.target === t || t.tagName === 'BUTTON') { ui.drawer = null; rerender(); } break;
      case 'log-int': S.logInteraction({ brand_id: t.dataset.id, event_type: $('#li-ev').value, outcome: $('#li-out').value || undefined, campaign_id: $('#li-camp').value }); break;
      case 'new-opp': {
        const brand = t.dataset.brand || prompt('Brand name or ID:'); if (!brand) break; const val = prompt('Proposed value ₹:', '100000'); if (val == null) break;
        const camps = E.clean(st).campaigns; const cid = prompt('Source campaign ID (' + camps.map((c) => c.sponsor_campaign_id + '=' + c.campaign_name).join(', ') + '):', 'SC02');
        try { S.addOpportunity({ brand_id: brand, brand_name: brand, proposed_value_inr: val, campaign_id: cid }); } catch (err) { alert(err.message); } break;
      }
      case 'new-brand': { const n = prompt('Brand name:'); if (!n) break; const ind = prompt('Industry:', 'Consumer products'); S.addBrand({ brand_name: n, industry: ind, owner_name: 'Riya Kapoor' }); break; }
      case 'new-pay': { const id = prompt('Opportunity ID (e.g. O001):'); if (!id) break; const amt = prompt('Amount ₹:'); if (!amt) break; try { S.logCollection({ opportunity_id: id.trim(), amount_inr: amt }); } catch (err) { alert(err.message); } break; }
      case 'plan-sc': ui.planScenario = t.dataset.s; render(); break;
      case 'plan-reset': S.resetPlan(); break;
      case 'set-target': { const q = $('#tg-q').value, c = $('#tg-c').value; if (!q && !c) break; S.setTargets({ qualified_brands_goal: q || undefined, confirmed_partnerships_goal: c || undefined }); break; }
      case 'export': { const blob = new Blob([JSON.stringify(st, null, 1)], { type: 'application/json' }); const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = 'sponsoros-export.json'; a.click(); break; }
      case 'reset': if (confirm('Reset all data, tasks and edits to the original dataset?')) { S.reset(window.SOURCE_DATA); CP.reset(); renderCopilotShell(); } break;
      case 'ai-save': { localStorage.setItem('sponsoros.ai', JSON.stringify({ provider: $('#ai-p').value, model: $('#ai-m').value.trim(), apiKey: $('#ai-k').value.trim(), baseUrl: $('#ai-b').value.trim() })); $('#ai-status').textContent = 'Saved.'; renderCopilotShell(); break; }
    }
  });
  document.addEventListener('change', async (e) => {
    const t = e.target; const act = t.dataset && t.dataset.act; if (!act) return;
    try {
      switch (act) {
        case 'asof': if (t.value) S.setAsOf(t.value); break;
        case 'camp-status': S.updateCampaign(t.dataset.id, { status: t.value }); break;
        case 'camp-budget': S.updateCampaign(t.dataset.id, { budget_inr: t.value || 0 }); break;
        case 'opp-stage': { const r = S.updateOpportunity(t.dataset.id, { stage: t.value }); if (r.note) alert(r.note); break; }
        case 'opp-val': S.updateOpportunity(t.dataset.id, { proposed_value_inr: t.value }); break;
        case 'f': ui.filters[t.dataset.k] = t.value; render(); break;
        case 'task-status': S.updateTask(t.dataset.id, { status: t.value }); break;
        case 'set-qual': if (t.value) S.setQualification({ brand_id: t.dataset.id, status: t.value }); break;
        case 'plan': { const pct = ['p_conv', 'p_prop', 'p_sign', 'collect_pct'].includes(t.dataset.f); S.updatePlan(t.dataset.sc, t.dataset.k, t.dataset.f, pct ? Number(t.value) / 100 : t.value); break; }
        case 'import': await importFile(t.files[0]); break;
      }
    } catch (err) { alert(err.message); }
  });
  document.addEventListener('input', (e) => { const t = e.target; if (t.dataset && t.dataset.act === 'brand-q') { ui.brandQuery = t.value; const pos = t.selectionStart; render(); const n = $('[data-act="brand-q"]'); n.focus(); n.setSelectionRange(pos, pos); } });
  document.addEventListener('keydown', (e) => { if (e.target.id === 'cp-in' && e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); const q = e.target.value.trim(); e.target.value = ''; ask(q); } if (e.key === 'Escape') { closeModal(); if (ui.drawer) { ui.drawer = null; rerender(); } } });

  async function importFile(file) {
    if (!file) return;
    if (file.name.endsWith('.json')) { const j = JSON.parse(await file.text()); if (j.src && j.ext) { S.state = j; S.save(); } else { S.loadDataset(j, file.name); } CP.reset(); renderCopilotShell(); return; }
    if (!window.XLSX) throw new Error('xlsx parser not bundled');
    const wb = window.XLSX.read(await file.arrayBuffer(), { type: 'array', cellDates: true });
    const M = { Event: 'event', Targets: 'targets', Brands: 'brands', 'Sponsor contacts': 'contacts', 'Sponsor campaigns': 'campaigns', 'Sponsor interactions': 'interactions', 'Brand qualification': 'qualification', 'Partner opportunities': 'opportunities', 'Opportunity history': 'oppHistory', 'Sponsor activations': 'activations', 'Field guide': 'fieldGuide' };
    const out = {}; const pad = (n) => String(n).padStart(2, '0');
    const fmt = (v) => { if (v instanceof Date) { const d = new Date(v.getTime() - v.getTimezoneOffset() * 60000); return d.toISOString().slice(0, 19); } if (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}([ T]\d{2}:\d{2}(:\d{2})?)?/.test(v)) { const s = v.replace(' ', 'T').slice(0, 19); return s.length === 10 ? s + 'T00:00:00' : s.length === 16 ? s + ':00' : s; } return v; };
    for (const [sheet, key] of Object.entries(M)) {
      const ws = wb.Sheets[sheet]; if (!ws) { if (key !== 'fieldGuide' && key !== 'activations') throw new Error('Missing sheet: ' + sheet); out[key] = []; continue; }
      out[key] = window.XLSX.utils.sheet_to_json(ws, { defval: null, raw: true }).map((r) => { const o = {}; for (const [k, v] of Object.entries(r)) o[k] = fmt(v); return o; });
    }
    void pad; S.loadDataset(out, file.name + ' (imported)'); CP.reset(); renderCopilotShell();
  }

  /* ---------------- boot ---------------- */
  window.addEventListener('DOMContentLoaded', () => {
    S.init(window.SOURCE_DATA);
    S.subscribe(() => rerender());
    renderCopilotShell(); render();
  });
  window.__ui = { render, ask };
})();
