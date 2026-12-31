# Pulsa · versión web

Estos son los archivos ya compilados. El código está en https://github.com/jmgo93/pulsa

La partida la lleva la tele o un móvil, y los demás se conectan por internet. No hay servidor propio.

## Publicar tu propia copia
1. Crea en GitHub un repositorio **público**, por ejemplo `pulsa`.
2. **Add file > Upload files** y arrastra **todos los archivos de esta carpeta**, sin meterlos en otra.
3. **Settings > Pages > Deploy from a branch**, rama `main`, carpeta `/ (root)`, **Save**.
4. En uno o dos minutos estará en `https://TU-USUARIO.github.io/pulsa/`.

## Jugar
1. En la tele abre esa dirección, elige **Esta es la tele** y pulsa **Encender el plató**.
2. Escanead el QR. Vale wifi o datos.
3. No cierres la página de la tele: es la que lleva la partida. Si se recarga, sigue donde estaba.

## Que la partida la lleve un móvil
Sirve si la tele es antigua, lenta o no tiene navegador.
1. En el móvil abre la dirección y toca **Llevarla en este móvil**.
2. **Si la tele tiene navegador:** abre en ella `…/pulsa/tele` y escribe en el móvil las seis letras que salen. También se puede empezar por la tele y escanear su código.
3. **Si no lo tiene:** toca **Duplicar este móvil en la tele** y sigue los pasos (AirPlay, Smart View o Enviar pantalla).
4. Deja ese móvil con batería y con Pulsa abierta. Si lo bloqueas o cambias de aplicación, la partida espera a que vuelvas.

## Instalarla como app
En el móvil, **Instalar la app** explica los pasos según el navegador. Se instala desde la portada, la sala o el podio. En el iPhone, la app no comparte memoria con Safari: hay que escribir el código de la tele la primera vez.

Sin conexión se abren la portada, el editor y el asistente. Para jugar hace falta internet.

## Preguntas desde el móvil
Las que se crean en un móvil se quedan en ese móvil. Para jugarlas, entra en la sala, lleva tú el mando y toca **Qué preguntamos > Cargar preguntas**.

## Música
En la sala, **Música**: la del juego, tus canciones, un vídeo de YouTube o ninguna. Las canciones se quedan en el aparato donde las añades y suenan en él: si es un móvil, conéctalo a un altavoz.

## Probar el salvapantallas
Deja la tele en la sala, sin tocar nada, más tiempo del que suele tardar en saltar. Abajo pone **Pantalla protegida** y los minutos que lleva.
Si salta igualmente, desactívalo en los ajustes de la tele o conecta un ordenador por HDMI.

## Cambiar cosas
| Archivo | Para qué |
|---|---|
| `editor.html` | Escribir preguntas propias o crearlas con una IA. Se quedan guardadas **en ese navegador** |
| `mis-preguntas.json` | Preguntas para todo el que abra tu copia. Pega aquí el JSON que descarga el editor |
| `config.js` | Intermediarios. Aquí irá tu servidor propio (MQTT por `wss://`) |

## Límites
- Las teles de 2015 o anteriores pueden no abrir la página. Con ellas, duplica un móvil o usa un cable HDMI.
- Las voces ocupan unos 70 MB en la carpeta, pero cada aparato descarga solo las frases que usa.
- Las fotos se piden a Wikimedia: esa web ve la dirección de internet de la tele, como cualquier página con fotos suyas.
- Los intermediarios son públicos y sin garantía. Los mensajes van cifrados con el código de la sala.
- Las soluciones están en `preguntas.json`, visible para quien lo busque. Con servidor propio no pasa.
- El pulsador es algo menos fino que en red local, porque cada pulsación viaja por internet.
