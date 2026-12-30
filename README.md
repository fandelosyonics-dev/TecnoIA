# TecnoIA

Asistente general con Gemini, interfaz web y bot de Discord. La web puede desplegarse en Vercel; el bot de Discord es un proceso persistente aparte y puede desplegarse en un host de bots/Node compatible.

## Bot de Discord: comando `/channel`

1. Crea una aplicación y un bot en [Discord Developer Portal](https://discord.com/developers/applications), activa el intent privilegiado **Message Content Intent** y agrega el bot al servidor con permisos para ver canales, leer historial, enviar mensajes y usar comandos de aplicación.
2. Configura el servicio del bot con `npm run start:bot` (instalación: `npm install`).
3. Añade las variables secretas `DISCORD_TOKEN`, `DISCORD_CLIENT_ID` y `GEMINI_API_KEY`. `GEMINI_MODEL` es opcional; por defecto usa `gemini-3.5-flash-lite`.
4. Monta un disco persistente en `/data` y configura `DATA_DIR=/data` para que la selección de canal sobreviva al reinicio del servicio.
5. Invita el bot al servidor y ejecuta `/channel`, elige el canal. El comando requiere permiso **Administrar servidor**. El bot solo responde a mensajes nuevos en el canal configurado para ese servidor.

No pongas tokens ni claves en el repositorio. Activa almacenamiento persistente para conservar la configuración entre despliegues.

## Web

La API web está en `api/chat.js`, la interfaz en `public/` y el servidor local en `server.js`. En Vercel configura `GEMINI_API_KEY` como variable sensible del servidor y redepliega. El bot requiere su propio proceso siempre activo; no se ejecuta dentro de una función web.
