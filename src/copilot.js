/* =====================================================================
   SponsorOS Copilot: an LLM that answers ONLY through tools that run on
   the live app state (same engine as the dashboard). Write actions are
   proposed, shown as a confirmation card, and executed only after the
   user clicks Confirm.
   Providers: Gemini (direct key or /api/chat proxy) or any
   OpenAI-compatible endpoint (OpenAI, Groq, OpenRouter...).
   ===================================================================== */
(function (root) {
  'use strict';
  const E = root.Engine;
  const asOfProp = { as_of: { type: 'string', description: 'Snapshot date YYYY-MM-DD (end of day IST). Omit to use the date selected in the app.' } };

  const READ_TOOLS = [
    { name: 'get_overview', description: 'Headline KPIs at a snapshot date: confirmed partnerships vs goal, qualified brands vs goal, confirmed value (cash vs in-kind), simulated cash collected, open & weighted pipeline, days to event.', parameters: { type: 'object', properties: { ...asOfProp } } },
    { name: 'get_funnel', description: 'Brand-level funnel (distinct brands): researched → reached → responded → meeting → qualified → opportunity → proposal → confirmed, with step conversion %. Optionally for one campaign.', parameters: { type: 'object', properties: { ...asOfProp, campaign_id: { type: 'string', description: 'SC01..SC06 or omit for all' } } } },
    { name: 'get_campaign_metrics', description: 'Scorecard for every sponsor acquisition campaign: touches, brands reached, replies, positive reply rate, meetings, qualified, opportunities, confirmed, win rate, confirmed value, open pipeline, assumed budget & cost per confirmed, status.', parameters: { type: 'object', properties: { ...asOfProp } } },
    { name: 'get_diagnostics', description: 'Automatic diagnosis: flags, weakest funnel step, warm vs cold channel comparison, stalled opportunities (14+ days in stage), overdue tasks.', parameters: { type: 'object', properties: { ...asOfProp } } },
    { name: 'get_forecast', description: 'Weighted forecast of open opportunities using empirical stage x channel-type win rates; projected confirmed value.', parameters: { type: 'object', properties: { ...asOfProp } } },
    { name: 'get_breakdown', description: 'Opportunity outcomes grouped by a dimension.', parameters: { type: 'object', properties: { ...asOfProp, dimension: { type: 'string', enum: ['industry', 'owner', 'campaign', 'support_type', 'stage', 'channel'] } }, required: ['dimension'] } },
    { name: 'get_timeseries', description: 'Weekly or daily series (with cumulative) of a metric, optionally for one campaign.', parameters: { type: 'object', properties: { ...asOfProp, metric: { type: 'string', enum: ['touches', 'replies', 'positive_replies', 'meetings_booked', 'meetings_held', 'opt_outs', 'proposals_sent', 'confirmations', 'confirmed_value', 'cash_collected'] }, grain: { type: 'string', enum: ['week', 'day'] }, campaign_id: { type: 'string' } }, required: ['metric'] } },
    { name: 'get_brand', description: 'Everything about one brand (by name or ID): contacts, qualification history, interaction timeline, opportunities, activations, tasks.', parameters: { type: 'object', properties: { ...asOfProp, brand: { type: 'string' } }, required: ['brand'] } },
    { name: 'get_opportunity', description: 'One opportunity (by ID, brand name or name): current state, full stage history, simulated collections.', parameters: { type: 'object', properties: { ...asOfProp, opportunity: { type: 'string' } }, required: ['opportunity'] } },
    { name: 'query_data', description: 'Flexible filter + aggregate over a table at the snapshot date. Use for any question the other tools do not cover. Tables: brands, contacts, campaigns, interactions, opportunities, qualification_latest, qualification_history, opportunity_history, activations, targets. Call get_data_dictionary first if unsure of field names.', parameters: { type: 'object', properties: { ...asOfProp, table: { type: 'string' }, filters: { type: 'array', items: { type: 'object', properties: { field: { type: 'string' }, op: { type: 'string', enum: ['eq', 'neq', 'in', 'contains', 'gt', 'gte', 'lt', 'lte', 'is_null', 'not_null'] }, value: { type: 'string' } }, required: ['field'] } }, group_by: { type: 'string' }, aggregate: { type: 'string', enum: ['count', 'count_distinct', 'sum', 'avg', 'min', 'max', 'list'] }, field: { type: 'string', description: 'Field for count_distinct/sum/avg/min/max' }, limit: { type: 'integer' } }, required: ['table'] } },
    { name: 'list_tasks', description: 'Tasks in the execution tracker, optionally filtered.', parameters: { type: 'object', properties: { status: { type: 'string', enum: ['open', 'in_progress', 'blocked', 'done'] }, owner_name: { type: 'string' }, campaign_id: { type: 'string' } } } },
    { name: 'get_plan_model', description: 'The 2027 Mumbai sponsorship plan model (assumptions): per-channel funnel prospects → conversations → proposals → signed → confirmed ₹ → cash ₹, for base and stretch, plus inventory.', parameters: { type: 'object', properties: { scenario: { type: 'string', enum: ['base', 'stretch'] } } } },
    { name: 'get_data_dictionary', description: 'Tables, fields, enums, duplicate rows removed, and the list of things the data does NOT contain. Use before saying something cannot be answered.', parameters: { type: 'object', properties: {} } },
    { name: 'calculate', description: 'Exact arithmetic. ALWAYS use this instead of mental math. Supports + - * / ( ) and % (e.g. 24/28*100).', parameters: { type: 'object', properties: { expression: { type: 'string' } }, required: ['expression'] } },
  ];
  const WRITE_TOOLS = [
    { name: 'create_task', description: 'PROPOSE a new task (needs user confirmation).', parameters: { type: 'object', properties: { title: { type: 'string' }, owner_name: { type: 'string' }, due_date: { type: 'string', description: 'YYYY-MM-DD' }, priority: { type: 'string', enum: ['low', 'medium', 'high'] }, campaign_id: { type: 'string' }, opportunity_id: { type: 'string' }, brand_id: { type: 'string' }, notes: { type: 'string' } }, required: ['title'] } },
    { name: 'update_task', description: 'PROPOSE a change to a task (needs confirmation).', parameters: { type: 'object', properties: { task_id: { type: 'string' }, status: { type: 'string', enum: ['open', 'in_progress', 'blocked', 'done'] }, owner_name: { type: 'string' }, due_date: { type: 'string' }, priority: { type: 'string' }, notes: { type: 'string' } }, required: ['task_id'] } },
    { name: 'update_opportunity', description: 'PROPOSE a stage/value change for an opportunity (needs confirmation). Appends a new history version.', parameters: { type: 'object', properties: { opportunity_id: { type: 'string' }, stage: { type: 'string', enum: E.STAGES }, proposed_value_inr: { type: 'number' }, confirmed_value_inr: { type: 'number' }, owner_name: { type: 'string' } }, required: ['opportunity_id'] } },
    { name: 'update_campaign', description: 'PROPOSE a campaign decision: status (active|scale|change|paused|stopped), assumed budget, notes (needs confirmation).', parameters: { type: 'object', properties: { campaign_id: { type: 'string' }, status: { type: 'string', enum: ['active', 'scale', 'change', 'paused', 'stopped'] }, budget_inr: { type: 'number' }, notes: { type: 'string' } }, required: ['campaign_id'] } },
    { name: 'log_decision', description: 'PROPOSE recording a decision in the decision log (needs confirmation).', parameters: { type: 'object', properties: { text: { type: 'string' }, campaign_id: { type: 'string' } }, required: ['text'] } },
  ];
  const WRITE_NAMES = new Set(WRITE_TOOLS.map((t) => t.name));

  function runRead(name, a, state) {
    const asOf = a.as_of || state.ui.asOf;
    switch (name) {
      case 'get_overview': return E.overview(state, asOf);
      case 'get_funnel': return E.funnel(state, asOf, a.campaign_id);
      case 'get_campaign_metrics': return E.campaignMetrics(state, asOf);
      case 'get_diagnostics': return E.diagnostics(state, asOf);
      case 'get_forecast': return E.forecast(state, asOf);
      case 'get_breakdown': return E.breakdown(state, asOf, a.dimension);
      case 'get_timeseries': return E.timeseries(state, asOf, a.metric, a.grain || 'week', a.campaign_id);
      case 'get_brand': return E.brandDetail(state, asOf, a.brand);
      case 'get_opportunity': return E.opportunityDetail(state, asOf, a.opportunity);
      case 'query_data': return E.query(state, asOf, a);
      case 'list_tasks': return { as_of_app_date: state.ui.asOf, tasks: (state.ext.tasks || []).filter((t) => (!a.status || t.status === a.status) && (!a.owner_name || t.owner_name.toLowerCase().includes(a.owner_name.toLowerCase())) && (!a.campaign_id || t.campaign_id === a.campaign_id)) };
      case 'get_plan_model': { const sc = a.scenario || 'base'; const p = state.ext.plan; return { label: 'PLAN ASSUMPTIONS (not source data)', window: p.window, scenario: sc, ...E.planModel({ channels: p.scenarios[sc] }), inventory: p.inventory, inventory_face_value_inr: E.sum(p.inventory, (r) => r.slots * r.price_inr) }; }
      case 'get_data_dictionary': return E.dataDictionary(state);
      case 'calculate': return E.calculate(a.expression);
      default: return { error: 'unknown tool ' + name };
    }
  }
  function runWrite(name, a, actor = 'copilot') {
    const S = root.Store;
    switch (name) {
      case 'create_task': return S.addTask(a, actor);
      case 'update_task': { const { task_id, ...p } = a; return S.updateTask(task_id, p, actor); }
      case 'update_opportunity': { const { opportunity_id, ...p } = a; return S.updateOpportunity(opportunity_id, p, actor); }
      case 'update_campaign': { const { campaign_id, ...p } = a; return S.updateCampaign(campaign_id, p, actor); }
      case 'log_decision': return S.logDecision(a, actor);
      default: throw new Error('unknown write ' + name);
    }
  }

  function systemPrompt(state) {
    const ev = (state.src.event || [])[0] || {};
    const C = E.clean(state);
    return `You are the Growth Analyst & Copilot inside SponsorOS, the sponsorship command center for ${ev.event_name || 'the festival'} (event ${ev.event_starts_at} to ${ev.event_ends_at}, IST). The team's goal is to maximise sponsorship cash collected before the festival.
The app's selected snapshot date is ${state.ui.asOf} (end of day IST). Unless the user names another date, answer as of that date and say which date you used. Campaign IDs: ${C.campaigns.map((c) => c.sponsor_campaign_id + '=' + c.campaign_name + ' (' + c.channel + ', owner ' + c.owner_name + ')').join('; ')}.

RULES
1. Never state a number you did not get from a tool in THIS conversation. Use tools for every metric, and the calculate tool for any arithmetic (ratios, differences, %). Re-query after data changes; do not reuse stale numbers.
2. Ground every claim: mention the tool/metric it came from in plain words (e.g. "campaign scorecard: 0 of 11 opportunities confirmed").
3. Separate EVIDENCE (source data) from ASSUMPTIONS. Fields ending in _SIMULATED (collections ledger) or _ASSUMED (budgets) and the plan model are NOT source data—label them each time.
4. If the data cannot answer (e.g. loss reasons, real bank receipts, spend, causal uplift, other years), say so plainly, check get_data_dictionary.NOT_IN_SOURCE_DATA, explain what data would be needed, and offer the closest answer the data does support. Flag small samples (n<10).
5. Diagnose before recommending: compare campaigns, find the bottleneck step, then recommend scale / change / stop with the threshold that justifies it.
6. To change anything (tasks, opportunity stage/value, campaign status, decision log) call the matching write tool. It only PROPOSES the change; the user must click Confirm. Never say a change was made until you see a confirmation message. Propose at most 3 actions at once.
7. Confirmed value is a reported partnership value, not cash received. In-kind deals are not cash.
8. Be concise and decision-oriented: lead with the answer, then 2-5 bullet points of evidence, then a recommendation or next step. Use ₹ with Indian digit grouping (e.g. ₹22,40,000 or ₹22.4L). Plain English.`;
  }

  /* ---------------- providers ---------------- */
  function cfg() {
    let c = {}; try { c = JSON.parse(localStorage.getItem('sponsoros.ai') || '{}'); } catch (e) { /* noop */ }
    return { provider: c.provider || 'auto', model: c.model || '', apiKey: c.apiKey || '', baseUrl: c.baseUrl || 'https://api.openai.com/v1' };
  }
  let proxyAvailable = null;
  async function checkProxy() {
    if (proxyAvailable !== null) return proxyAvailable;
    if (typeof location !== 'undefined' && !/^https?:$/.test(location.protocol)) { proxyAvailable = false; return false; }
    try { const r = await fetch('/api/chat', { method: 'GET' }); const j = await r.json(); proxyAvailable = !!(j && j.ok); root.__proxyInfo = j; } catch (e) { proxyAvailable = false; }
    return proxyAvailable;
  }
  async function resolveProvider() {
    const c = cfg();
    if (c.provider === 'openai') return { kind: 'openai', ...c, model: c.model || 'gpt-4o-mini' };
    if (c.provider === 'gemini' && c.apiKey) return { kind: 'gemini-direct', ...c, model: c.model || 'gemini-flash-latest' };
    if (await checkProxy()) return { kind: 'gemini-proxy', ...c, model: c.model || (root.__proxyInfo && root.__proxyInfo.model) || 'gemini-flash-latest' };
    if (c.apiKey) return { kind: 'gemini-direct', ...c, model: c.model || 'gemini-flash-latest' };
    return null;
  }

  function toGemini(history) {
    const contents = [];
    for (const m of history) {
      if (m.role === 'user') { const last = contents[contents.length - 1]; if (last && last.role === 'user') last.parts.push({ text: m.text }); else contents.push({ role: 'user', parts: [{ text: m.text }] }); }
      else if (m.role === 'assistant') contents.push({ role: 'model', parts: m.raw && m.raw.length ? m.raw : [...(m.text ? [{ text: m.text }] : []), ...(m.toolCalls || []).map((t) => ({ functionCall: { name: t.name, args: t.args } }))] });
      else if (m.role === 'tool') {
        const part = { functionResponse: { name: m.name, response: { result: m.result } } };
        const last = contents[contents.length - 1];
        if (last && last.role === 'user' && last.parts.every((x) => x.functionResponse)) last.parts.push(part); else contents.push({ role: 'user', parts: [part] });
      }
    }
    return contents;
  }
  function toOpenAI(history, sys) {
    const msgs = [{ role: 'system', content: sys }];
    for (const m of history) {
      if (m.role === 'user') msgs.push({ role: 'user', content: m.text });
      else if (m.role === 'assistant') msgs.push({ role: 'assistant', content: m.text || null, ...(m.toolCalls && m.toolCalls.length ? { tool_calls: m.toolCalls.map((t) => ({ id: t.id, type: 'function', function: { name: t.name, arguments: JSON.stringify(t.args || {}) } })) } : {}) });
      else if (m.role === 'tool') msgs.push({ role: 'tool', tool_call_id: m.id, content: JSON.stringify(m.result).slice(0, 60000) });
    }
    return msgs;
  }
  // Gemini's schema subset: strip keys it rejects
  function gSchema(s) { if (Array.isArray(s)) return s.map(gSchema); if (s && typeof s === 'object') { const o = {}; for (const [k, v] of Object.entries(s)) { if (['additionalProperties', '$schema'].includes(k)) continue; o[k] = gSchema(v); } return o; } return s; }

  async function callModel(p, history, sys, tools) {
    if (p.kind === 'openai') {
      const r = await fetch(p.baseUrl.replace(/\/$/, '') + '/chat/completions', { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + p.apiKey }, body: JSON.stringify({ model: p.model, temperature: 0.2, messages: toOpenAI(history, sys), tools: tools.map((t) => ({ type: 'function', function: t })), tool_choice: 'auto' }) });
      const j = await r.json(); if (!r.ok) throw new Error((j.error && j.error.message) || ('HTTP ' + r.status));
      const msg = j.choices[0].message;
      return { text: msg.content || '', toolCalls: (msg.tool_calls || []).map((tc) => ({ id: tc.id, name: tc.function.name, args: safeJSON(tc.function.arguments) })) };
    }
    const body = { systemInstruction: { parts: [{ text: sys }] }, contents: toGemini(history), tools: [{ functionDeclarations: tools.map((t) => { const d = gSchema(t); if (!d.parameters || !Object.keys(d.parameters.properties || {}).length) delete d.parameters; return d; }) }] };
    let r;
    if (p.kind === 'gemini-proxy') r = await fetch('/api/chat', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ model: p.model, body }) });
    else r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(p.model)}:generateContent`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': p.apiKey }, body: JSON.stringify(body) });
    const j = await r.json(); if (!r.ok || j.error) throw new Error((j.error && (j.error.message || j.error)) || ('HTTP ' + r.status));
    const cand = (j.candidates || [])[0]; if (!cand) throw new Error('Empty response from model' + (j.promptFeedback ? ' (' + JSON.stringify(j.promptFeedback) + ')' : ''));
    const parts = (cand.content && cand.content.parts) || [];
    return { raw: parts, text: parts.filter((x) => x.text && !x.thought).map((x) => x.text).join(''), toolCalls: parts.filter((x) => x.functionCall).map((x, i) => ({ id: 'g' + Date.now() + i, name: x.functionCall.name, args: x.functionCall.args || {} })) };
  }
  function safeJSON(s) { try { return JSON.parse(s || '{}'); } catch (e) { return {}; } }

  /* ---------------- conversation loop ---------------- */
  const Copilot = {
    history: [], pending: [], busy: false,
    READ_TOOLS, WRITE_TOOLS, runRead, runWrite, systemPrompt, toGemini, toOpenAI, resolveProvider, cfg,
    _callModel: callModel, // swappable in tests
    reset() { this.history = []; this.pending = []; },
    async ask(text, ui) {
      const state = root.Store.state;
      const p = await resolveProvider();
      if (!p) throw new Error('NO_PROVIDER');
      this.history.push({ role: 'user', text });
      const tools = [...READ_TOOLS, ...WRITE_TOOLS];
      for (let step = 0; step < 10; step++) {
        const res = await this._callModel(p, this.history, systemPrompt(root.Store.state), tools);
        this.history.push({ role: 'assistant', text: res.text, toolCalls: res.toolCalls, raw: res.raw });
        if (!res.toolCalls.length) { ui && ui.onAnswer(res.text); return res.text; }
        if (res.text) ui && ui.onThought && ui.onThought(res.text);
        for (const tc of res.toolCalls) {
          let result;
          if (WRITE_NAMES.has(tc.name)) {
            const id = 'A' + Date.now() + Math.floor(Math.random() * 1000);
            this.pending.push({ id, name: tc.name, args: tc.args, status: 'pending' });
            result = { status: 'PENDING_USER_CONFIRMATION', action_id: id, note: 'Shown to the user as a confirmation card. Not executed yet.' };
            ui && ui.onProposal && ui.onProposal(this.pending[this.pending.length - 1]);
          } else {
            try { result = runRead(tc.name, tc.args || {}, state); } catch (e) { result = { error: e.message }; }
            ui && ui.onTool && ui.onTool(tc.name, tc.args, result);
          }
          this.history.push({ role: 'tool', id: tc.id, name: tc.name, result });
        }
      }
      const msg = 'I stopped after 10 tool steps without a final answer. Try narrowing the question.';
      ui && ui.onAnswer(msg); return msg;
    },
    confirm(id) {
      const a = this.pending.find((x) => x.id === id); if (!a || a.status !== 'pending') return null;
      try { const r = runWrite(a.name, a.args, 'copilot'); a.status = 'done'; a.result = r; this.history.push({ role: 'user', text: `[System note] The user CONFIRMED action ${id} (${a.name}). Result: ${JSON.stringify(r)}` }); return r; }
      catch (e) { a.status = 'error'; a.error = e.message; this.history.push({ role: 'user', text: `[System note] Action ${id} (${a.name}) FAILED: ${e.message}` }); throw e; }
    },
    cancel(id) { const a = this.pending.find((x) => x.id === id); if (!a) return; a.status = 'cancelled'; this.history.push({ role: 'user', text: `[System note] The user CANCELLED action ${id} (${a.name}). Do not execute it.` }); },
  };
  root.Copilot = Copilot;
})(typeof window !== 'undefined' ? window : globalThis);
