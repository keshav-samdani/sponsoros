// Offline test of the copilot loop with a scripted mock model that speaks Gemini's wire format.
globalThis.localStorage = { _s: {}, getItem(k) { return this._s[k] ?? null; }, setItem(k, v) { this._s[k] = String(v); } };
globalThis.fetch = async (url, opt) => { calls.push({ url, body: JSON.parse(opt.body || '{}') }); return { ok: true, json: async () => script.shift()(JSON.parse(opt.body)) }; };
const calls = [];
require('../src/engine.js'); require('../src/store.js'); require('../src/copilot.js');
const src = require('../src/source_data.json');
Store.storage = null; Store.init(src);
localStorage.setItem('sponsoros.ai', JSON.stringify({ provider: 'gemini', apiKey: 'test', model: 'gemini-flash-latest' }));
const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) process.exitCode = 1; };
const fc = (name, args, sig) => ({ candidates: [{ content: { role: 'model', parts: [{ functionCall: { name, args }, ...(sig ? { thoughtSignature: sig } : {}) }] } }] });
const txt = (t) => ({ candidates: [{ content: { role: 'model', parts: [{ text: t }] } }] });
let lastToolResult;
const script = [
  (b) => { ok(b.tools[0].functionDeclarations.every((d) => !d.parameters || Object.keys(d.parameters.properties).length), 'no empty-object params sent'); ok(b.systemInstruction.parts[0].text.includes('2025-04-20'), 'system prompt has as-of'); return fc('get_campaign_metrics', {}, 'SIG1'); },
  (b) => { const last = b.contents[b.contents.length - 1]; lastToolResult = last.parts[0].functionResponse.response.result; ok(last.role === 'user' && last.parts[0].functionResponse.name === 'get_campaign_metrics', 'functionResponse returned'); ok(b.contents[1].parts[0].thoughtSignature === 'SIG1', 'thought signature replayed'); return fc('calculate', { expression: '0/33*100' }); },
  (b) => fc('create_task', { title: 'Stop Past Conversation Revival', owner_name: 'Kabir Shah', due_date: '2025-04-22', priority: 'high', campaign_id: 'SC06' }),
  (b) => { const r = b.contents[b.contents.length - 1].parts[0].functionResponse.response.result; ok(r.status === 'PENDING_USER_CONFIRMATION', 'write is pending, not executed'); return txt('Cold channels: 0 of 33. I drafted a task — please confirm.'); },
  // follow-up after confirm
  (b) => { const notes = b.contents.filter((c) => c.role === 'user' && c.parts[0].text && c.parts[0].text.includes('CONFIRMED')); ok(notes.length === 1, 'model sees confirmation note'); return fc('list_tasks', { status: 'open' }); },
  (b) => txt('Task T0001 is open for Kabir Shah.'),
];
(async () => {
  const proposals = [];
  const before = Store.state.ext.tasks.length;
  const ans = await Copilot.ask('Which campaign should we stop?', { onAnswer() {}, onTool() {}, onProposal: (a) => proposals.push(a) });
  ok(Array.isArray(lastToolResult) && lastToolResult.length === 6, 'tool ran on live state (6 campaigns)');
  ok(ans.includes('confirm'), 'final answer returned');
  ok(Store.state.ext.tasks.length === before, 'no task created before confirm');
  Copilot.confirm(proposals[0].id);
  ok(Store.state.ext.tasks.length === before + 1 && Store.state.ext.tasks.slice(-1)[0].created_by === 'copilot', 'task created after confirm');
  await Copilot.ask('What is open now?', { onAnswer() {}, onTool() {} });
  // changed-data check: tools see edits
  Store.updateOpportunity('O050', { stage: 'partner_confirmed' });
  ok(Copilot.runRead('get_overview', {}, Store.state).confirmed_partnerships === 25, 'tools reflect edited data');
  // OpenAI conversion sanity
  const oa = Copilot.toOpenAI(Copilot.history, 'sys');
  ok(oa.filter((m) => m.role === 'tool').every((m) => oa.some((x) => x.tool_calls && x.tool_calls.some((t) => t.id === m.tool_call_id))), 'openai tool ids paired');
  ok(Copilot.runRead('query_data', { table: 'opportunities', filters: [{ field: 'stage', op: 'eq', value: 'lost' }], aggregate: 'list' }, Store.state).value.length === 7, 'query lost list = 7');
  ok(Copilot.runRead('get_brand', { brand: 'nonexistent brand xyz' }, Store.state).error, 'unknown brand -> error, not hallucination');
  console.log('calls made:', calls.length);
})();
