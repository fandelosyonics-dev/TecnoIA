# TecnoIA

Asistente general con Gemini, interfaz web y bot de Discord. La web se publica en Vercel; el bot se ejecuta como proceso persistente aparte.

## Arrancar el bot de Discord

El hosting puede iniciar `index.js` desde la raíz del repositorio; ese archivo arranca `bot.js`. El bot acepta el token en la variable que ya uses en el panel: `DISCORD_TOKEN`, `BOT_TOKEN` o `TOKEN`.

1. En [Discord Developer Portal](https://discord.com/developers/applications), activa **Message Content Intent** para el bot e invítalo con los permisos de ver canales, leer historial, enviar mensajes y usar comandos de aplicación.
2. En las variables secretas del hosting, deja el token del bot como `TOKEN` (o `DISCORD_TOKEN` / `BOT_TOKEN`) y añade `GEMINI_API_KEY` para que pueda generar respuestas. `GEMINI_MODEL` es opcional; por defecto `gemini-3.5-flash-lite`.
3. Mantén `npm install` como instalación. Arranca con `node index.js` o `npm run start:bot`.
4. Si quieres conservar el canal configurado al reiniciar, monta un disco persistente en `/data` y configura `DATA_DIR=/data`.
5. Con el bot en línea, un administrador usa `/channel` y elige el canal de respuestas de texto. Para generar una imagen, cualquier persona puede usar `/imaginar` y escribir una descripción en español; el bot publica la imagen en el canal donde se invocó. La generación depende de la disponibilidad y cuota del modelo de imágenes de Gemini.

No pegues tokens en GitHub ni en archivos del repositorio. `.env.example` solo muestra los nombres; sus valores están vacíos. Si un token quedó expuesto, rótalo en el portal correspondiente.

## Web

La interfaz está en `public/` y la API en `api/chat.js`. En Vercel configura `GEMINI_API_KEY` como variable sensible del servidor y redepliega. `DISCORD_TOKEN` configura el proceso persistente del bot; no convierte a Vercel en un host de bot siempre activo.
