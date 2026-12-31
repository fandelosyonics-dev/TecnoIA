const fs = require('node:fs/promises');
const path = require('node:path');
const {
  Client,
  GatewayIntentBits,
  PermissionFlagsBits,
  SlashCommandBuilder,
  ChannelType,
  ActivityType,
  AttachmentBuilder
} = require('discord.js');

const token = process.env.DISCORD_TOKEN || process.env.BOT_TOKEN || process.env.TOKEN;
const geminiKey = process.env.GEMINI_API_KEY;
const model = 'gemini-3.5-flash-lite';
const imageModel = 'gemini-3.1-flash-lite-image';
const dataDir = process.env.DATA_DIR || path.join(__dirname, 'data');
const configPath = path.join(dataDir, 'channel-config.json');

if (!token) {
  console.error('Falta el token de Discord. Define DISCORD_TOKEN, BOT_TOKEN o TOKEN en el panel del hosting.');
  process.exit(1);
}

const channelCommand = new SlashCommandBuilder()
  .setName('channel')
  .setDescription('Elige el canal donde TecnoIA responderá en este servidor.')
  .setDefaultMemberPermissions(PermissionFlagsBits.ManageGuild)
  .addChannelOption(option => option
    .setName('canal')
    .setDescription('Canal de texto para las respuestas de TecnoIA')
    .addChannelTypes(ChannelType.GuildText, ChannelType.GuildAnnouncement)
    .setRequired(true));

const imagineCommand = new SlashCommandBuilder()
  .setName('imaginar')
  .setDescription('Genera una imagen a partir de una descripción en español.')
  .addStringOption(option => option
    .setName('descripcion')
    .setDescription('Describe la imagen que quieres crear')
    .setMaxLength(1000)
    .setRequired(true));

const commandsToRegister = [channelCommand, imagineCommand];

const client = new Client({
  intents: [GatewayIntentBits.Guilds, GatewayIntentBits.GuildMessages, GatewayIntentBits.MessageContent]
});

let channelByGuild = {};
let saveQueue = Promise.resolve();

async function loadConfig() {
  await fs.mkdir(dataDir, { recursive: true });
  try {
    const parsed = JSON.parse(await fs.readFile(configPath, 'utf8'));
    channelByGuild = parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
    channelByGuild = {};
  }
}

function persistConfig() {
  saveQueue = saveQueue.then(async () => {
    await fs.mkdir(dataDir, { recursive: true });
    const temp = `${configPath}.tmp`;
    await fs.writeFile(temp, JSON.stringify(channelByGuild, null, 2), { mode: 0o600 });
    await fs.rename(temp, configPath);
  });
  return saveQueue;
}

async function registerCommand(guild) {
  const registered = await guild.commands.fetch();
  for (const command of commandsToRegister) {
    const existing = registered.find(item => item.name === command.name);
    if (existing) await existing.edit(command.toJSON());
    else await guild.commands.create(command.toJSON());
  }
}

async function sendLongMessage(channel, text) {
  const limit = 1900;
  let remaining = String(text || '').trim();
  if (!remaining) return;
  while (remaining.length > limit) {
    let splitAt = remaining.lastIndexOf('\n', limit);
    if (splitAt < Math.floor(limit * 0.55)) splitAt = remaining.lastIndexOf(' ', limit);
    if (splitAt < Math.floor(limit * 0.55)) splitAt = limit;
    await channel.send({ content: remaining.slice(0, splitAt) });
    remaining = remaining.slice(splitAt).trimStart();
  }
  if (remaining) await channel.send({ content: remaining });
}

async function askGemini(question) {
  if (!geminiKey) throw new Error('El bot está en línea, pero falta la variable GEMINI_API_KEY para responder con IA.');
  const needsSearch = /\b(busca|buscar|búscame|encuentra|canal(?:es)?|youtube|youtubers?|fuentes?|enlaces?|hoy|actual|actualidad|reciente|últim[oa]s?|noticias|precio|clima|tiempo real|quién es|qué pasó)\b/i.test(question);
  const payload = {
    system_instruction: { parts: [{ text: [
      'Eres TecnoIA, una asistente general, profesional, amable, paciente y resolutiva. Ayudas con preguntas de cualquier tema.',
      'Responde en el idioma de la persona. Sé clara, específica y directa; organiza en listas o pasos cuando ayuden.',
      'Si te piden canales, busca opciones reales, enlaza solo fuentes encontradas y explica por qué son relevantes. No inventes nombres, hechos ni enlaces.',
      'Para datos actuales usa búsqueda web cuando esté disponible. Reconoce incertidumbre y distingue hechos de recomendaciones.',
      'No afirmes haber hecho acciones que no realizaste.'
    ].join(' ') }] },
    contents: [{ role: 'user', parts: [{ text: question.slice(0, 8000) }] }],
    generationConfig: { temperature: 0.4, maxOutputTokens: 3500 }
  };
  if (needsSearch) payload.tools = [{ google_search: {} }];
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': geminiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 429) throw new Error('La cuota de Gemini está agotada por ahora.');
    if (response.status === 401 || response.status === 403) throw new Error('La clave de Gemini no tiene acceso. Revisa la variable GEMINI_API_KEY.');
    throw new Error('Gemini no está disponible en este momento.');
  }
  const candidate = data.candidates?.[0];
  const answer = (candidate?.content?.parts || []).map(part => part.text || '').join('').trim();
  if (!answer) throw new Error('Gemini no devolvió una respuesta. Inténtalo de nuevo.');
  const links = (candidate?.groundingMetadata?.groundingChunks || [])
    .map(chunk => chunk.web)
    .filter(web => web?.uri && /^https:\/\//i.test(web.uri))
    .map(web => `• [${String(web.title || web.uri).replace(/[\[\]]/g, '')}](${web.uri})`);
  const uniqueLinks = [...new Set(links)].slice(0, 5);
  return uniqueLinks.length ? `${answer}\n\nFuentes:\n${uniqueLinks.join('\n')}` : answer;
}

async function generateImage(prompt) {
  if (!geminiKey) throw new Error('Falta la variable secreta GEMINI_API_KEY en el hosting.');
  const payload = {
    contents: [{ role: 'user', parts: [{ text: `Crea una imagen basada en esta descripción. Si incluyes texto visible dentro de la imagen, escríbelo en español. Descripción: ${prompt.slice(0, 1000)}` }] }],
    generationConfig: { responseModalities: ['TEXT', 'IMAGE'], imageConfig: { aspectRatio: '1:1' } }
  };
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(imageModel)}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': geminiKey, 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(180000)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (response.status === 429) throw new Error('Se agotó la cuota de generación de imágenes de Gemini.');
    if (response.status === 401 || response.status === 403) throw new Error('La clave GEMINI_API_KEY no tiene permiso para generar imágenes.');
    if (response.status === 404) throw new Error(`El modelo de imágenes ${imageModel} no está disponible para esta clave.`);
    throw new Error('Gemini no pudo generar la imagen en este momento.');
  }
  const parts = data.candidates?.[0]?.content?.parts || [];
  const imagePart = parts.find(part => part.inlineData?.data || part.inline_data?.data);
  const image = imagePart?.inlineData || imagePart?.inline_data;
  if (!image?.data) {
    const blockReason = data.promptFeedback?.blockReason;
    if (blockReason) throw new Error('La solicitud fue bloqueada por las políticas de generación de imágenes. Prueba con otra descripción.');
    throw new Error('Gemini no devolvió una imagen. Prueba describiéndola de otra manera.');
  }
  const mimeType = image.mimeType || image.mime_type || 'image/png';
  if (!['image/png', 'image/jpeg', 'image/webp'].includes(mimeType)) throw new Error('Gemini devolvió un formato de imagen no compatible.');
  const extension = mimeType === 'image/jpeg' ? 'jpg' : mimeType === 'image/webp' ? 'webp' : 'png';
  return new AttachmentBuilder(Buffer.from(image.data, 'base64'), { name: `tecnoia-imagen.${extension}` });
}

client.once('ready', async () => {
  client.user.setPresence({ status: 'dnd', activities: [{ name: 'TecnoIA', type: ActivityType.Custom, state: 'Observando todo lo que me escribes' }] });
  console.log(`TecnoIA conectada como ${client.user.tag}`);
  for (const guild of client.guilds.cache.values()) {
    try { await registerCommand(guild); }
    catch (error) { console.error(`No se pudo registrar /channel en ${guild.id}:`, error.message); }
  }
});

client.on('guildCreate', async guild => {
  try { await registerCommand(guild); }
  catch (error) { console.error(`No se pudo registrar /channel en ${guild.id}:`, error.message); }
});

client.on('interactionCreate', async interaction => {
  if (!interaction.isChatInputCommand()) return;
  if (interaction.commandName === 'imaginar') {
    const prompt = interaction.options.getString('descripcion', true).trim();
    await interaction.deferReply();
    try {
      const image = await generateImage(prompt);
      return interaction.editReply({ content: `Imagen generada a partir de: “${prompt.slice(0, 700)}”`, files: [image] });
    } catch (error) {
      console.error('Error generando imagen con /imaginar:', error.message);
      return interaction.editReply({ content: `No pude crear la imagen: ${error.message}` });
    }
  }
  if (interaction.commandName !== 'channel') return;
  if (!interaction.memberPermissions?.has(PermissionFlagsBits.ManageGuild)) {
    return interaction.reply({ content: 'Solo alguien con permiso Administrar servidor puede cambiar el canal.', ephemeral: true });
  }
  const target = interaction.options.getChannel('canal', true);
  if (!target.isTextBased() || !target.guild) {
    return interaction.reply({ content: 'Elige un canal de texto de este servidor.', ephemeral: true });
  }
  const me = interaction.guild.members.me;
  const permissions = target.permissionsFor(me);
  if (!permissions?.has([PermissionFlagsBits.ViewChannel, PermissionFlagsBits.SendMessages, PermissionFlagsBits.ReadMessageHistory])) {
    return interaction.reply({ content: 'Necesito ver el canal, enviar mensajes y leer el historial para responder ahí.', ephemeral: true });
  }
  channelByGuild[interaction.guildId] = target.id;
  try {
    await persistConfig();
    return interaction.reply({ content: `Listo: responderé en <#${target.id}>.`, ephemeral: true });
  } catch (error) {
    delete channelByGuild[interaction.guildId];
    console.error('No se pudo guardar la configuración:', error);
    return interaction.reply({ content: 'No pude guardar el canal. Verifica que DATA_DIR permita escritura y tenga almacenamiento persistente.', ephemeral: true });
  }
});

client.on('messageCreate', async message => {
  if (!message.guild || message.author.bot || message.webhookId) return;
  if (channelByGuild[message.guild.id] !== message.channelId) return;
  const question = message.content.trim();
  if (!question) return;
  let typingTimer;
  try {
    await message.channel.sendTyping();
    typingTimer = setInterval(() => {
      message.channel.sendTyping().catch(error => console.error('No pude renovar el indicador de escritura:', error.message));
    }, 8000);
    const answer = await askGemini(question);
    await sendLongMessage(message.channel, answer);
  } catch (error) {
    console.error('Error respondiendo en Discord:', error.message);
    await message.reply({ content: `No pude responder esta vez: ${error.message}` }).catch(() => {});
  } finally {
    if (typingTimer) clearInterval(typingTimer);
  }
});

loadConfig()
  .then(() => client.login(token))
  .catch(error => { console.error('No pude cargar la configuración del bot:', error); process.exit(1); });
