# Pendiente

## Sin probar
- **Teles y móviles físicos.** Todo se ha probado en navegadores de ordenador que imitan pantallas y toques. La pantalla de la tele se ha ejecutado además en Chromium 66, de 2018, con los cinco juegos.
- **La web con datos móviles o varias redes a la vez.** La versión publicada se ha jugado entera (cinco juegos, cuatro móviles, intermediarios públicos reales) con `npm run publicada`, pero desde un solo ordenador y una sola conexión.
- **Safari**, en iPhone y en Mac.
- **La instalación en móviles de verdad.** Un navegador de ordenador da la app por instalable y las guías salen según el navegador, con los pasos de las ayudas de Apple y Google. Los de Samsung Internet, Firefox y Chrome para iPhone están escritos sin poder comprobarlos.
- **El prompt con ChatGPT y Gemini de verdad.** Se ha probado con respuestas escritas a mano que imitan sus fallos habituales.
- **`iniciar.command` e `iniciar.sh`** en Mac y Linux, y el cortafuegos de Windows en un equipo limpio.
- **Sesiones de varias horas**, y si el salvapantallas de cada marca de tele respeta el vídeo.

## Por revisar
- **Voces:** ninguna persona ha escuchado las 593 frases nuevas. Un reconocedor las entiende igual que las originales. Donde más puede fallar es en nombres extranjeros sueltos. Una frase concreta se repite con `python herramientas/genera_voz.py <modelo> --otra "texto exacto"`.
- **Contenido:** las preguntas están repasadas, pero sin fuente enlazada una a una.
- **Licencia de la voz:** el modelo se afinó a partir de la voz inglesa «lessac». Hay que comprobarlo antes de vender el juego.
- **Licencia del código:** no hay ninguna puesta. Sin ella, otras personas pueden verlo, pero no reutilizarlo.

## Sin hacer
- Audio y vídeo en las preguntas.
- Más juegos: La trola, La bomba, dibujo y demás.
- Calibrar el retraso de imagen de la tele.
- Historial de veladas y temporadas.
- Varias salas a la vez en un mismo servidor, y servidor propio para la versión web.
- Dictar las órdenes con la voz.
- Enviar desde el móvil preguntas con foto.
- Leer el QR desde dentro de la app instalada.
