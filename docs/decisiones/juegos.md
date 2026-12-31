# Juegos y reglas · 31 de diciembre de 2026

Un juego implementa la interfaz `Modo` ([tipos.ts](../../src/dominio/tipos.ts)): recibe acciones y devuelve **resultados**. Los puntos los pone [puntos.ts](../../src/dominio/puntos.ts), para que todos pesen parecido en una velada. Para añadir uno: su archivo en `src/modos`, una línea en `indice.ts` y su dibujo en la tele y en el móvil.

| Juego | Reparto |
|---|---|
| Todos a la vez | De 1000 a 500 según la rapidez, más 100 por cada acierto seguido hasta 500 |
| Pulsador | 500; en rebote, 250. Si la sala quiere, fallar resta 250 |
| Aproxímate | 1000, 600 y 300 a los más cercanos, y 500 más por clavarlo |
| Lluvia rápida | 200 por acierto. Si la sala quiere, fallar resta 100 |
| La escalera | 1000 por escalón. Desde la grada, 200 por acierto |
| La trola | 1000 por dar con la verdad y 500 por cada persona que pica con la tuya |
| Pásale la bomba | 200 por acierto. Cuando estalla, 300 para quienes se libran. Si la sala quiere, a quien le estalla se le restan 300 |
| La apuesta | Se ganan o se pierden 100, 300, 600 o 1000. Empieza con 1000 de regalo |
| Último en pie | 300 por acierto con vida y 500 por cada vida que queda al acabar. Desde la grada, 200 por acierto |

- **La escalera enseña premios de hasta un millón, pero al marcador pasan escalones.** Con el premio real, los demás juegos no servirían de nada.
- **Caer no es irse.** Quien cae o se planta sigue contestando desde la grada: en casa nadie quiere mirar un cuarto de hora. Si ya no sube nadie, el juego termina.
- **El 50 % y el público los resuelve la mesa.** El móvil recibe qué opciones se quitan, no cuál es la buena.
- **Quien pierde la conexión en la escalera no cae**, porque no ha podido contestar.
- **Aproxímate premia a la mitad de la mesa**, con tres como mucho. Con dos personas, solo puntúa una.
- **Equipos por media**, no por suma. En el pulsador, un fallo deja fuera a todo el equipo.
- **Pregunta de oro** si hay empate en cabeza: un pulsador en el que solo juegan quienes empatan. Se juega una; si nadie acierta, comparten puesto.
- **Quien llega tarde** empieza con la puntuación más baja de la sala. Se puede apagar.
- **Por qué estos cuatro nuevos:** son los que más cambian lo que pasa en el sofá (mentir, pasarse algo, arriesgar, sobrevivir) y sirven con cualquier pregunta que ya exista, también las propias.
- **La bomba no enseña el tiempo.** Dura entre 20 y 45 s y nadie lo sabe: ni la tele ni los móviles reciben ese dato, solo que sigue encendida. El tiempo de leer cuenta, pero el de pasar de pregunta no. A quien le llega al final le quedan al menos 3 s. Si quien la tiene pierde la conexión, pasa a la siguiente persona.
- **En la apuesta se ve el tema, no la pregunta**, y solo se puede perder lo ganado en ese juego: nadie se arruina para el resto de la velada. Quien está a cero juega 100 de prestado.
- **En último en pie, si iban a caer todos a la vez, no cae nadie.** Si no, podía acabar sin nadie en pie.
- **La trola** rechaza la respuesta buena y los insultos sin decirlo en la tele, junta las trolas iguales y completa con respuestas falsas de la pregunta. No usa las que no se entienden sin opciones («¿Cuál de estos…?»).
- **Una partida puede mezclar juegos:** un poco de cada uno, salteados ([cómo](preguntas-y-musica.md#mezclar-juegos)).
- **Órdenes escritas con gramática cerrada**, sin IA: si no las entiende, lo dice. Dar puntos, anular y terminar piden confirmación, y solo da puntos quien presenta sin jugar.
- **Duración de las veladas:** una prueba simula cuatro personas con las voces reales y falla si se aleja más de un 20 % de lo que dice el botón.
