# TecnoIA

Chat web en español con una interfaz adaptable a móvil y un backend Node.js que conecta de forma segura con cualquier proveedor compatible con la API de chat de OpenAI.

## Ejecutar localmente

Requiere Node.js 18 o superior. Define variables de entorno; no pongas claves en el código ni en GitHub:

```sh
MODEL_API_KEY=tu_clave MODEL_NAME=gpt-4o-mini npm start
```

Abre `http://localhost:3000`.

## Variables para Railway u otro hosting

- `MODEL_API_KEY`: clave secreta del proveedor de IA.
- `MODEL_BASE_URL`: opcional; por defecto `https://api.openai.com/v1`.
- `MODEL_NAME`: opcional; por defecto `gpt-4o-mini`.
- `PORT`: Railway lo define automáticamente.

El servidor añade `/chat/completions` a `MODEL_BASE_URL`. Guarda `MODEL_API_KEY` solo como variable secreta del servicio de hosting. La aplicación no necesita ni usa Client ID de OAuth.
