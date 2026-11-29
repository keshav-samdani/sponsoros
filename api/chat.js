// Vercel serverless function: keeps the Gemini key on the server.
// GET  /api/chat  -> { ok, model }  (lets the app auto-detect the proxy)
// POST /api/chat  { model?, body } -> forwards body to Gemini generateContent.
// If Google is overloaded (429/500/503), it retries and then falls back to
// backup models so the copilot keeps answering.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

module.exports = async function handler(req, res) {
  const key = process.env.GEMINI_API_KEY;
  const defaultModel = process.env.GEMINI_MODEL || 'gemini-flash-lite-latest';
  const fallbacks = (process.env.GEMINI_FALLBACK_MODELS || 'gemini-flash-latest,gemini-2.5-flash').split(',').map((s) => s.trim()).filter(Boolean);
  if (req.method === 'GET') return res.status(200).json({ ok: !!key, model: defaultModel, fallbacks });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set on the server' });
  try {
    const { model, body } = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const first = (model || defaultModel).replace(/[^a-zA-Z0-9.\-_]/g, '');
    const chain = [first, ...fallbacks.filter((m) => m !== first)];
    const perAttemptMs = Number(process.env.GEMINI_ATTEMPT_MS || 22000);
    const deadline = Date.now() + Number(process.env.GEMINI_TOTAL_MS || 55000);
    let last = { status: 500, json: { error: 'no attempt made' } };
    for (let i = 0; i < chain.length; i++) {
      const m = chain[i];
      const left = deadline - Date.now();
      if (left < 3000) break;
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), Math.min(left, i === chain.length - 1 ? left : perAttemptMs));
      let r, j;
      try {
        r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
          method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body), signal: ctrl.signal,
        });
        j = await r.json().catch(() => ({ error: { message: 'Bad JSON from Gemini' } }));
      } catch (e) {
        clearTimeout(timer);
        last = { status: 504, json: { error: { message: `Gemini (${m}) took too long — Google's free tier is busy. Please retry.` } } };
        continue;
      }
      clearTimeout(timer);
      if (r.ok) { res.setHeader('x-model-used', m); return res.status(200).json(j); }
      last = { status: r.status, json: j };
      if (![429, 500, 502, 503, 504].includes(r.status)) break; // real error (bad request etc.): don't retry
      await sleep(300);
    }
    return res.status(last.status).json(last.json);
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
};
