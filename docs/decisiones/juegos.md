# Juegos y reglas · 30 de diciembre de 2026

Un juego implementa la interfaz `Modo` ([tipos.ts](../../src/dominio/tipos.ts)): recibe acciones y devuelve **resultados**. Los puntos los pone [puntos.ts](../../src/dominio/puntos.ts), para que todos pesen parecido en una velada. Para añadir uno: su archivo en `src/modos`, una línea en `indice.ts` y su dibujo en la tele y en el móvil.

| Juego | Reparto |
|---|---|
| Todos a la vez | De 1000 a 500 según la rapidez, más 100 por cada acierto seguido hasta 500 |
| Pulsador | 500; en rebote, 250. Si la sala quiere, fallar resta 250 |
| Aproxímate | 1000, 600 y 300 a los más cercanos, y 500 más por clavarlo |
| Lluvia rápida | 200 por acierto. Si la sala quiere, fallar resta 100 |
| La escalera | 1000 por escalón. Desde la grada, 200 por acierto |

- **La escalera enseña premios de hasta un millón, pero al marcador pasan escalones.** Con el premio real, los demás juegos no servirían de nada.
- **Caer no es irse.** Quien cae o se planta sigue contestando desde la grada: en casa nadie quiere mirar un cuarto de hora. Si ya no sube nadie, el juego termina.
- **El 50 % y el público los resuelve la mesa.** El móvil recibe qué opciones se quitan, no cuál es la buena.
- **Quien pierde la conexión en la escalera no cae**, porque no ha podido contestar.
- **Aproxímate premia a la mitad de la mesa**, con tres como mucho. Con dos personas, solo puntúa una.
- **Equipos por media**, no por suma. En el pulsador, un fallo deja fuera a todo el equipo.
- **Pregunta de oro** si hay empate en cabeza: un pulsador en el que solo juegan quienes empatan. Se juega una; si nadie acierta, comparten puesto.
- **Quien llega tarde** empieza con la puntuación más baja de la sala. Se puede apagar.
- **Órdenes escritas con gramática cerrada**, sin IA: si no las entiende, lo dice. Dar puntos, anular y terminar piden confirmación, y solo da puntos quien presenta sin jugar.
- **Duración de las veladas:** una prueba simula cuatro personas con las voces reales y falla si se aleja más de un 20 % de lo que dice el botón.
