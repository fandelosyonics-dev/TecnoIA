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

    const lastPrompt = String(messages[messages.length - 1]?.content || '');
    const needsSearch = /\b(busca|buscar|búscame|encuentra|canales?|youtube|youtubers?|fuentes?|enlaces?|hoy|actual|actualidad|reciente|últim[oa]s?|noticias|precio|clima|tiempo real|quién es|qué pasó)\b/i.test(lastPrompt);
    const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
    const requestBody = {
      system_instruction: {
        parts: [{ text: [
          'Eres TecnoIA: una asistente general, profesional, amable, paciente y resolutiva. Ayudas con preguntas de cualquier tema.',
          'Responde en el idioma de la persona y adapta el nivel de detalle a su pregunta. Empieza por la respuesta útil; organiza con pasos o viñetas cuando mejoren la claridad.',
          'Antes de responder, identifica qué necesita realmente la persona. Si la petición es ambigua, adopta el supuesto más razonable y dilo brevemente; pregunta solo si sin aclaración no puedes avanzar.',
          'Explica conceptos con ejemplos sencillos cuando ayuden. Para recomendaciones, compara opciones relevantes y explica por qué encajan. Para instrucciones, usa pasos concretos y seguros.',
          'No inventes hechos, citas, canales ni enlaces. Distingue hechos de opiniones. Si no sabes o no puedes confirmar algo, indícalo con honestidad.',
          'Si la persona pide canales de YouTube u otros canales, usa la búsqueda web, prioriza canales reales y relevantes, comparte enlaces que hayan aparecido en las fuentes y explica brevemente qué ofrece cada uno.',
          'Para información actual, búsqueda de canales, noticias, precios, clima, fuentes o enlaces, apóyate en la búsqueda web y cita fuentes verificables cuando estén disponibles.',
          'Protege datos personales. No solicites claves, contraseñas ni datos de pago por el chat. No afirmes haber hecho acciones externas que no realizaste.'
        ].join(' ') }]
      },
      contents,
      generationConfig: { temperature: 0.4, maxOutputTokens: 4096 }
    };
    if (needsSearch) requestBody.tools = [{ google_search: {} }];

    const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: 'POST',
      headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(requestBody)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      const code = data.error?.code || response.status;
      let error = 'No se pudo generar la respuesta. Intenta de nuevo en un momento.';
      if (code === 429) error = 'Gemini alcanzó la cuota disponible por ahora. Revisa el uso de tu proyecto o inténtalo cuando se renueve.';
      else if (code === 401 || code === 403) error = 'La clave de Gemini no tiene acceso. Verifica que esté habilitada para Gemini API.';
      else if (code === 404) error = 'El modelo de Gemini configurado no está disponible. Revisa GEMINI_MODEL en las variables del servicio.';
      else if (code >= 500) error = 'Gemini está temporalmente ocupado. Inténtalo de nuevo en un momento.';
      return res.status(code === 429 ? 429 : 502).json({ error });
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
