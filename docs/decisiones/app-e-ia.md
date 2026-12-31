# App instalable y preguntas con IA · 30 de diciembre de 2026

## App
- **Solo en la versión web.** Los navegadores no instalan nada desde una dirección sin https, y en casa la dirección es `http://192.168…`.
- **La red siempre primero.** El trabajador (`src/pages/sw.ts`) pide cada archivo a la red y solo usa su copia si falla o tarda más de 5 s. La tele y los móviles hablan entre sí, así que tienen que llevar la misma versión; con la copia primero, una app instalada iría una versión por detrás.
- **No toca la página de la tele, las voces ni los vídeos.** Safari pide los vídeos a trozos y una copia entera los rompe.
- **Borra solo sus cajas (`pulsa-…`)**: en github.io todos los proyectos de una cuenta comparten almacén.
- **Una guía por navegador.** Chrome y Edge dan un botón que instala; Safari no, así que se explican los pasos. Desde iOS 26 el sistema ya no dice su versión, pero Safari sí. Pasos según [Apple](https://support.apple.com/es-es/guide/iphone/iphea86e5236/ios) y [Google](https://support.google.com/chrome/answer/9658361?hl=es&co=GENIE.Platform%3DAndroid).
- **En el iPhone, la app instalada no ve lo que guarda Safari** y entra como otro móvil. Por eso la guía ofrece salir de la sala antes: si no, el nombre seguiría cogido.
- «Ahora no» calla la invitación 30 días. Queda el enlace de la portada y el de **Más**.

## Preguntas con IA
- **La app no llama a ninguna IA.** No hay clave que proteger ni que pagar, y solo sale lo que la persona copia. El asistente (`src/editor/asistente.ts`) construye el texto y los enlaces a ChatGPT y Gemini van sin datos.
- **El prompt sale de `src/dominio/ia.ts`**, puro y con pruebas: su propio ejemplo tiene que pasar la validación del juego.
- **Lectura tolerante, validación estricta.** Se aceptan texto alrededor, comas de más, comillas sin escapar, varias listas y listas cortadas. Si no está claro cuál es la buena, la pregunta se rechaza: un índice puede empezar en 0 o en 1.
- **La IA no da direcciones de fotos, porque se las inventa.** Da el título de un artículo de la Wikipedia y la app busca su foto libre, con autoría. Si no la hay, la pregunta vuelve con el motivo.
- **Nada entra sin repasarlo.** Las que fallan vuelven a la IA con su motivo.
- **Del móvil a la tele por la sala**, en tandas de menos de 4 KB con confirmación. Repetir el envío no duplica. Solo quien lleva el mando y entre partidas. Las fotos incrustadas no caben; las de internet sí, porque solo viaja su dirección.
- **Viven en la sala** (`cargadas`), no en las preguntas guardadas del aparato de la tele: quien viene de visita no escribe en casa ajena.
- **El mando espera 3 minutos** a quien está cargando preguntas, en vez de 15 s: tiene que salir a otra aplicación a copiarlas.
