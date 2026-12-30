# TecnoIA

Asistente general con Gemini, interfaz web y bot de Discord. El proyecto web se publica en Vercel. El bot de Discord necesita ejecutarse como proceso persistente en un servicio aparte; una función web no mantiene la conexión de Discord en línea 24/7.

## Bot de Discord: comando `/channel`

1. Crea una aplicación y un bot en [Discord Developer Portal](https://discord.com/developers/applications), activa **Message Content Intent** y agrega el bot al servidor con permisos para ver canales, leer historial, enviar mensajes y usar comandos de aplicación.
2. En el servicio persistente del bot, ejecuta `npm install` y usa `npm run start:bot` como comando de inicio.
3. Añade estas variables en el panel de secretos del servicio:
   - `DISCORD_TOKEN`: token del bot de Discord; **no lo agregues al repositorio, a GitHub ni al código**.
   - `DISCORD_CLIENT_ID`: ID de la aplicación de Discord.
   - `GEMINI_API_KEY`: clave de Gemini API.
   - `GEMINI_MODEL`: opcional; por defecto `gemini-3.5-flash-lite`.
   - `DATA_DIR`: ruta del disco persistente, por ejemplo `/data`.
4. Monta almacenamiento persistente en `/data`, invita el bot al servidor y ejecuta `/channel`. El comando requiere **Administrar servidor**; el bot responderá los mensajes nuevos en el canal elegido.

Hay una plantilla vacía en `.env.example` para identificar los nombres de las variables. Nunca pongas tokens reales en ese archivo. Si el token de Discord se expuso, restablécelo desde Discord Developer Portal.

## Web

La interfaz está en `public/` y la API de chat en `api/chat.js`. En Vercel configura `GEMINI_API_KEY` como variable secreta del servidor y redepliega. La variable `DISCORD_TOKEN` corresponde solo al servicio persistente del bot; ponerla en Vercel no mantiene al bot de Discord conectado.
