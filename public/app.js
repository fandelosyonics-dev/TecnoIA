const form = document.querySelector('#form');
const input = document.querySelector('#input');
const messagesEl = document.querySelector('#messages');
const send = document.querySelector('#send');
let history = [];

function addMessage(role, text, extra = '') {
  document.querySelector('#welcome')?.remove();
  const el = document.createElement('div');
  el.className = `msg ${role} ${extra}`;
  el.textContent = text;
  messagesEl.appendChild(el);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return el;
}

function addSources(container, sources = []) {
  const valid = sources.filter(source => source?.url && /^https:\/\//i.test(source.url));
  if (!valid.length) return;
  const box = document.createElement('div');
  box.className = 'sources';
  const label = document.createElement('strong');
  label.textContent = 'Fuentes';
  box.appendChild(label);
  const list = document.createElement('ul');
  for (const source of valid) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = source.url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = source.title || source.url;
    item.appendChild(link);
    list.appendChild(item);
  }
  box.appendChild(list);
  container.appendChild(box);
}

async function submitText(text) {
  const prompt = text.trim();
  if (!prompt || send.disabled) return;
  addMessage('user', prompt);
  history.push({ role: 'user', content: prompt });
  input.value = '';
  input.style.height = 'auto';
  send.disabled = true;
  const waiting = addMessage('assistant', 'Preparando una respuesta…');
  try {
    const response = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ messages: history })
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || 'No se pudo obtener respuesta.');
    waiting.textContent = data.answer;
    addSources(waiting, data.sources);
    history.push({ role: 'assistant', content: data.answer });
  } catch (error) {
    waiting.className = 'msg error';
    waiting.textContent = error.message;
    history.pop();
  } finally {
    send.disabled = false;
    input.focus();
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }
}

form.addEventListener('submit', e => { e.preventDefault(); submitText(input.value); });
input.addEventListener('input', () => { input.style.height = 'auto'; input.style.height = `${Math.min(input.scrollHeight, 180)}px`; });
input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); form.requestSubmit(); } });

document.querySelector('#clear').addEventListener('click', () => {
  history = [];
  messagesEl.innerHTML = '<div class="welcome" id="welcome"><div class="spark">✦</div><h1>Hola, soy TecnoIA</h1><p>¿Qué te gustaría crear, aprender o resolver hoy?</p><div class="suggestions"><button type="button">Dame ideas para un proyecto</button><button type="button">Explícame algo difícil de forma sencilla</button><button type="button">Ayúdame a escribir un mensaje</button></div></div>';
  bindSuggestions();
});

function bindSuggestions() {
  document.querySelectorAll('.suggestions button').forEach(button => button.addEventListener('click', () => submitText(button.textContent)));
}
bindSuggestions();
