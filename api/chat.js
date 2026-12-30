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

    const contents = messages.map(m => ({
      role: m?.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: String(m?.content || '').slice(0, 4000) }]
    }));

    if (!process.env.GEMINI_API_KEY) {
      return res.status(503).json({ error: 'Falta configurar GEMINI_API_KEY como variable secreta del servicio.' });
    }

    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: {
        'x-goog-api-key': process.env.GEMINI_API_KEY,
        'Content-Type': 'application/json'
      },
      body: JSON.stringify({
        system_instruction: {
          parts: [{ text: [
            'Eres TecnoIA, una asistente profesional, cercana y competente, capaz de ayudar con preguntas de cualquier tema.',
            'Responde en el idioma de la persona. Sé directa, ordenada y específica; usa pasos o listas solo cuando ayuden.',
            'Si te piden canales de YouTube u otros canales, búscalos en la web, prioriza canales oficiales o relevantes, y comparte nombres, enlaces y una breve razón para recomendarlos. No inventes canales, enlaces, cifras ni disponibilidad.',
            'Usa la búsqueda web cuando el usuario pida canales, fuentes, datos actuales o información que convenga verificar. Cita las fuentes que aparezcan en la búsqueda.',
            'Distingue hechos de recomendaciones. Si hay ambigüedad, di qué supuesto estás usando; si no sabes algo, dilo con honestidad.',
            'No afirmes haber realizado acciones que no hiciste.'
          ].join(' ') }]
        },
        contents,
        tools: [{ google_search: {} }],
        generationConfig: { temperature: 0.45, maxOutputTokens: 4096 }
      })
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      return res.status(502).json({ error: data.error?.message || `Gemini respondió con error (${response.status}).` });
    }

    const candidate = data.candidates?.[0];
    const answer = (candidate?.content?.parts || []).map(p => p.text || '').join('').trim();
    if (!answer) return res.status(502).json({ error: 'Gemini no devolvió una respuesta; intenta de nuevo.' });

    const sources = (candidate?.groundingMetadata?.groundingChunks || [])
      .map(chunk => chunk.web)
      .filter(web => web?.uri && /^https:\/\//i.test(web.uri))
      .map(web => ({ title: String(web.title || web.uri).slice(0, 180), url: web.uri }))
      .filter((source, index, all) => all.findIndex(item => item.url === source.url) === index)
      .slice(0, 6);

    return res.status(200).json({ answer, sources });
  } catch (error) {
    return res.status(500).json({ error: 'No se pudo procesar tu mensaje. Intenta de nuevo.' });
  }
};
