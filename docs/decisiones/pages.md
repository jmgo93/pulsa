# GitHub Pages · 30 de diciembre de 2026
- Pages no ejecuta código: la mesa (`src/mesa`) corre en la página de la tele o en la de un móvil ([detalles](movil-y-teles.md)). Es la misma que usa el servidor.
- **MQTT por WebSocket y no WebRTC:** funciona con datos móviles, wifi que aísla dispositivos y teles sin WebRTC.
- Se usan tres intermediarios a la vez. `canal.ts` numera, confirma, reenvía y ordena; `cifra.ts` cifra con AES-GCM y clave derivada del código.
- **Salvapantallas:** LG solo exceptúa el vídeo a pantalla completa (https://webostv.developer.lge.com/develop/guides/screensaver) y hay usuarios a los que Wake Lock se les queda colgado. Por eso el fondo es un vídeo que ocupa toda la imagen desde la carga.
- Cambio a servidor propio: usar `programa/servidor.mjs`, o apuntar `config.js` a un intermediario propio.
