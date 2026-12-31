# Decisiones · 31 de diciembre de 2026

| Regla | Cómo se cumple |
|---|---|
| El servidor manda | `dominio/motor.ts` es puro. El cliente envía intención y hora; `reloj.ts` acota la hora |
| La solución no sale antes | `vistas.ts` es la única salida. Los clips llevan nombre al azar y el de la explicación no existe hasta revelar |
| Libro de apuntes | `puntos.ts` solo añade. Anular apunta lo contrario |
| Un corte no pierde la partida | Estado en JSON puro, guardado tras cada cambio con archivo temporal y renombrado. En Windows se reintenta si otro programa lo está leyendo |
| Plan B | Sin grabación, voz del navegador; sin voz, texto con los mismos tiempos |

- **Latencia por mediana y con tope de 150 ms**, no por el máximo medido: el máximo lo podía inflar el propio móvil.
- **Ventana del pulsador de 120 a 250 ms** según el móvil más lento de la sala.
- **Los modos devuelven resultados, no puntos.** `puntos.ts` conoce rachas y perfiles.
- **Hora de juego:** se para en las pausas, así ningún plazo se corrige al seguir.
- **JSON en lugar de `node:sqlite`:** para una sala basta y funciona desde Node 20.
- **Una sala por programa.** Varias salas quedan para jugar a distancia.
- **Suspensión:** `SetThreadExecutionState` (Windows), `caffeinate` (Mac), `systemd-inhibit` (Linux). En la pantalla, Wake Lock (solo https o `localhost`, [MDN](https://developer.mozilla.org/docs/Web/API/Screen_Wake_Lock_API)) y vídeo a pantalla completa con pista de audio.
- **Cortes breves:** quien se desconecta sigue contando como presente 3 s, y 8 s tras reiniciar el programa. Sin ese margen, la pregunta se cerraba antes de que volviera. El móvil reenvía al conectar lo último que tocó, con el mismo identificador, y la mesa descarta lo repetido.
- **Una partida guardada caduca a las 4 horas.** Quedan los ajustes y las preguntas ya vistas, no la gente.
- **Voces en tomos con índice por texto**, y no en un archivo por frase: serían miles. Las 951 frases fijas y de los paquetes de siempre van en cuatro tomos, uno por ritmo; las de la enciclopedia, en uno por tema ([por qué](preguntas-y-musica.md#voces)).
- **El editor solo se abre desde `localhost`** y comprueba el origen al guardar: enseña soluciones y escribe en disco.
- **Las imágenes propias van incrustadas (`data:`)** y las de la enciclopedia se enseñan desde Wikimedia ([cómo](preguntas-y-musica.md#fotos-de-internet)). La tele las pide con un nombre al azar, así que el nombre no delata la respuesta.
- **Colores y formas propios** (sol, gota, hoja, luna), distintos de los concursos conocidos.

## Procedencia
| Pieza | Licencia |
|---|---|
| Voz: Piper `es_ES-davefx-medium`, sintética | Datos CC0 según su ficha, pero **afinada a partir de la voz inglesa «lessac»**. Comprueba esa licencia de origen antes de vender el juego |
| Bowlby One, Figtree | SIL OFL 1.1 |
| ws, qrcode-generator | MIT |
| Datos de las preguntas | Contrastados con Wikidata, CC0 |
| Fotos de internet | Wikimedia Commons, cada una con su licencia: [lista](https://jmgo93.github.io/pulsa/fotos.html) |
| Música, efectos, dibujos y vídeo de fondo | Creados con código para el proyecto |
