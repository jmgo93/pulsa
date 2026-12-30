# Pulsa · versión para GitHub Pages

La tele lleva la partida y los móviles se conectan a ella por internet. No hay servidor propio.

## Publicar
1. Crea en GitHub un repositorio **público**, por ejemplo `pulsa`.
2. **Add file > Upload files** y arrastra **todos los archivos de esta carpeta**, sin meterlos en otra.
3. **Settings > Pages > Deploy from a branch**, rama `main`, carpeta `/ (root)`, **Save**.
4. En uno o dos minutos estará en `https://TU-USUARIO.github.io/pulsa/`.

## Jugar
1. En la tele abre esa dirección, elige **Esta es la tele** y pulsa **Encender el plató**.
2. Escanead el QR. Vale wifi o datos.
3. No cierres la página de la tele: es la que lleva la partida. Si se recarga, sigue donde estaba.

## Probar el salvapantallas
Deja la tele en la sala, sin tocar nada, más tiempo del que suele tardar en saltar. Abajo pone **Pantalla protegida** y los minutos que lleva.
Si salta igualmente, desactívalo en los ajustes de la tele o conecta un ordenador por HDMI.

## Cambiar cosas
| Archivo | Para qué |
|---|---|
| `mis-preguntas.json` | Tus preguntas: `[{"texto":"…","opciones":["la buena","mal","mal","mal"]}]` |
| `config.js` | Intermediarios. Aquí irá tu servidor propio (MQTT por `wss://`) |

## Límites
- Los intermediarios son públicos y sin garantía. Los mensajes van cifrados con el código de la sala.
- Las soluciones están en `preguntas.json`, visible para quien lo busque. Con servidor propio no pasa.
- El pulsador es algo menos fino que en red local, porque cada pulsación viaja por internet.
