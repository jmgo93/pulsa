# Pendiente

## Sin probar
- **Teles y móviles físicos.** Todo se ha probado en navegadores de ordenador que imitan pantallas y toques. La pantalla de la tele se ha jugado entera además en Chromium 38, 47, 53 y 66, de 2014 a 2018, que son los motores de muchas teles de 2016 a 2019. En los de verdad pueden cambiar la memoria, los códecs y el mando.
- **Cuánto tarda en conectar una tele de 2016.** Chromium 38 calcula la clave de la sala con JavaScript: aquí es un segundo, pero el procesador de esas teles es mucho más lento.
- **Teles de 2015 o anteriores** (Samsung hasta 2016, LG hasta 2015): su navegador no se puede ejecutar en un ordenador. Con ellas, duplicar el móvil o usar un cable.
- **Certificados caducados.** Una tele muy vieja puede no fiarse de la dirección de GitHub y no abrir la página.
- **AirPlay, Smart View y Enviar pantalla.** Los pasos salen de las ayudas de Apple, Google y Samsung. Se ha probado la página que se duplica, no el envío a una tele. Puede haber retraso entre el sonido y la imagen.
- **El móvil que lleva la partida, bloqueado de verdad.** Se ha simulado el aviso que da el navegador. Un iPhone puede cerrar la página si pasa mucho tiempo: al volver, la partida se recupera de lo guardado.
- **La web con datos móviles o varias redes a la vez.** La versión publicada se ha jugado entera (cuatro móviles e intermediarios públicos reales) con `npm run publicada`, pero desde un solo ordenador y una sola conexión.
- **Safari**, en iPhone y en Mac.
- **La instalación en móviles de verdad.** Un navegador de ordenador da la app por instalable y las guías salen según el navegador, con los pasos de las ayudas de Apple y Google. Los de Samsung Internet, Firefox y Chrome para iPhone están escritos sin poder comprobarlos.
- **El prompt con ChatGPT y Gemini de verdad.** Se ha probado con respuestas escritas a mano que imitan sus fallos habituales.
- **`iniciar.command` e `iniciar.sh`** en Mac y Linux, y el cortafuegos de Windows en un equipo limpio.
- **YouTube y las canciones propias en una tele de verdad.** Suenan en un navegador de ordenador. YouTube no abre en teles antiguas: ahí vuelve la música del juego.
- **Los volúmenes al mezclar voz y música propia**, por alguien que los oiga: están puestos por cálculo.
- **Sesiones de varias horas**, y si el salvapantallas de cada marca de tele respeta el vídeo.

## Por revisar
- **Voces:** ninguna persona las ha escuchado, ni las 951 de siempre ni las 8.650 de la enciclopedia. Un reconocedor ha oído una muestra. Donde más puede fallar es en nombres extranjeros: se corrigen en `herramientas/pronuncia.txt`. Una frase se repite con `python herramientas/genera_voz.py <modelo> --otra "texto exacto"`.
- **Contenido:** los datos de las fichas cuadran con Wikidata, pero las pistas y unas 1.050 preguntas sueltas las ha escrito una IA y ninguna persona las ha repasado. Si ves un error, está en `herramientas/fichas`.
- **Fichas que no cuadran con Wikidata** (25 de 1.741): no dan preguntas. La lista sale al ejecutar `herramientas/contrasta.mjs`.
- **Licencia de la voz:** el modelo se afinó a partir de la voz inglesa «lessac». Hay que comprobarlo antes de vender el juego.
- **Licencia del código:** no hay ninguna puesta. Sin ella, otras personas pueden verlo, pero no reutilizarlo.

## Sin hacer
- Audio y vídeo en las preguntas.
- Más juegos: ¿Qué suena?, ¿Qué pasa ahora?, Panel de temas, Ordénalo, Robapuntos y dibujo. Los dos primeros necesitan audio y vídeo.
- Calibrar el retraso de imagen de la tele.
- Historial de veladas y temporadas.
- Varias salas a la vez en un mismo servidor, y servidor propio para la versión web.
- Dictar las órdenes con la voz.
- Enviar desde el móvil preguntas con fotos propias. Las que tienen la foto en internet sí se envían.
- Pasar canciones del móvil a la tele en la versión web: no caben por los intermediarios. En casa sí se puede.
- Leer en voz alta las explicaciones de la enciclopedia.
- Leer el QR desde dentro de la app instalada.
