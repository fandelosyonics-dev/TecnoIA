const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');

const PORT = Number(process.env.PORT || 3000);
const ROOT = path.join(__dirname, 'public');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.svg': 'image/svg+xml' };

function send(res, status, data, type = 'application/json; charset=utf-8') {
  res.writeHead(status, { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
  res.end(typeof data === 'string' ? data : JSON.stringify(data));
}

async function readBody(req) {
  let body = '';
  for await (const chunk of req) {
    body += chunk;
    if (body.length > 20000) throw new Error('El mensaje supera el límite permitido.');
  }
  return JSON.parse(body || '{}');
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'POST' && req.url === '/api/chat') {
    try {
      const { messages } = await readBody(req);
      if (!Array.isArray(messages) || messages.length === 0 || messages.length > 30) return send(res, 400, { error: 'Envía una conversación válida (máximo 30 mensajes).' });
      const clean = messages.map(m => ({ role: m.role === 'assistant' ? 'assistant' : 'user', content: String(m.content || '').slice(0, 4000) }));
      if (!process.env.GEMINI_API_KEY) return send(res, 503, { error: 'Falta configurar GEMINI_API_KEY como variable secreta del servicio.' });
      const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
      const contents = clean.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
      const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
        method: 'POST',
        headers: { 'x-goog-api-key': process.env.GEMINI_API_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          system_instruction: { parts: [{ text: 'Eres TecnoIA, una asistente general, útil, clara y amable. Ayuda con preguntas de cualquier tema y responde en español salvo que la persona use otro idioma. Si no sabes algo, dilo con honestidad. No afirmes haber realizado acciones que no hiciste.' }] },
          contents,
          generationConfig: { temperature: 0.7, maxOutputTokens: 4096 }
        })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return send(res, 502, { error: data.error?.message || `Gemini respondió con error (${response.status}).` });
      const answer = (data.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('').trim();
      if (!answer) return send(res, 502, { error: 'Gemini no devolvió una respuesta; intenta formularlo de otra manera.' });
      return send(res, 200, { answer });
    } catch (e) {
      return send(res, 400, { error: e.message || 'No se pudo procesar el mensaje.' });
    }
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: 'Método no permitido.' });
  let pathname = decodeURIComponent((req.url || '/').split('?')[0]);
  if (pathname === '/') pathname = '/index.html';
  const file = path.resolve(ROOT, `.${pathname}`);
  if (!file.startsWith(ROOT + path.sep)) return send(res, 403, { error: 'Acceso denegado.' });
  fs.readFile(file, (err, content) => {
    if (err) return send(res, 404, 'No se encontró la página.', 'text/plain; charset=utf-8');
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer' });
    res.end(content);
  });
});
server.listen(PORT, '0.0.0.0', () => console.log(`TecnoIA lista en el puerto ${PORT}`));
