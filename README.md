# TecnoIA

Chat web general en español con interfaz adaptable a móvil y backend Node.js conectado de forma segura a Gemini. La clave del modelo solo se lee en el servidor desde una variable de entorno; no la agregues al código ni a GitHub.

## Ejecutar localmente

Requiere Node.js 18 o superior. Configura tu clave de Gemini como variable de entorno y ejecuta:

```sh
GEMINI_API_KEY=tu_clave npm start
```

Abre `http://localhost:3000`.

## Variables para Railway u otro hosting

- `GEMINI_API_KEY`: clave secreta habilitada para Gemini API.
- `GEMINI_MODEL`: opcional; por defecto `gemini-3.5-flash-lite`.
- `PORT`: Railway lo define automáticamente.

Guarda `GEMINI_API_KEY` solo en las variables secretas del servicio. No la publiques ni la pongas en archivos del repositorio. El uso de la API está sujeto a cuotas y a las condiciones de tu proyecto de Google AI Studio.
