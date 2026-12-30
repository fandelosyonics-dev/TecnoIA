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
      if (!process.env.MODEL_API_KEY) return send(res, 503, { error: 'TecnoIA ya está instalada, pero falta configurar MODEL_API_KEY en las variables secretas del despliegue.' });
      const base = (process.env.MODEL_BASE_URL || 'https://api.openai.com/v1').replace(/\/$/, '');
      const model = process.env.MODEL_NAME || 'gpt-4o-mini';
      const response = await fetch(`${base}/chat/completions`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${process.env.MODEL_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ model, messages: [{ role: 'system', content: 'Eres TecnoIA, una asistente útil, clara y amable. Responde en español salvo que la persona use otro idioma. No afirmes haber realizado acciones que no hiciste.' }, ...clean], temperature: 0.7 })
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) return send(res, 502, { error: data.error?.message || `El proveedor del modelo respondió con error (${response.status}).` });
      const answer = data.choices?.[0]?.message?.content;
      if (!answer) return send(res, 502, { error: 'El proveedor no devolvió una respuesta.' });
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
