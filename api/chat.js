module.exports = async function handler(req, res) {
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST');
    return res.status(405).json({ error: 'Método no permitido.' });
  }
  try {
    const messages = req.body?.messages;
    if (!Array.isArray(messages) || messages.length < 1 || messages.length > 30) {
      return res.status(400).json({ error: 'Envía una conversación válida (máximo 30 mensajes).' });
    }
    const clean = messages.map(m => ({
      role: m?.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m?.content || '').slice(0, 4000) }]
    }));
    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'Falta configurar GEMINI_API_KEY como variable secreta en Vercel.' });
    }
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        system_instruction: { parts: [{ text: 'Eres TecnoIA, una asistente general, útil, clara y amable. Ayuda con preguntas de cualquier tema y responde en español salvo que la persona use otro idioma. Si no sabes algo, dilo con honestidad. No afirmes haber realizado acciones que no hiciste.' }] },
        contents: clean,
        generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
      })
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) return res.status(502).json({ error: data.error?.message || `Gemini respondió con error (${response.status}).` });
    const answer = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
    if (!answer) return res.status(502).json({ error: 'Gemini no devolvió una respuesta; intenta de nuevo.' });
    return res.status(200).json({ answer });
  } catch (error) {
    return res.status(500).json({ error: 'No se pudo procesar tu mensaje. Intenta de nuevo.' });
  }
};
