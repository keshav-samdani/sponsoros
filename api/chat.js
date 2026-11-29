// Vercel serverless function: keeps the Gemini key on the server.
// GET  /api/chat  -> { ok, model }  (lets the app auto-detect the proxy)
// POST /api/chat  { model?, body } -> forwards body to Gemini generateContent
module.exports = async function handler(req, res) {
  const key = process.env.GEMINI_API_KEY;
  const defaultModel = process.env.GEMINI_MODEL || 'gemini-flash-latest';
  if (req.method === 'GET') return res.status(200).json({ ok: !!key, model: defaultModel });
  if (req.method !== 'POST') return res.status(405).json({ error: 'POST only' });
  if (!key) return res.status(500).json({ error: 'GEMINI_API_KEY is not set on the server' });
  try {
    const { model, body } = typeof req.body === 'string' ? JSON.parse(req.body) : req.body;
    const m = (model || defaultModel).replace(/[^a-zA-Z0-9.\-_]/g, '');
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${m}:generateContent`, {
      method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(body),
    });
    const j = await r.json();
    return res.status(r.status).json(j);
  } catch (e) {
    return res.status(500).json({ error: String(e.message || e) });
  }
}
