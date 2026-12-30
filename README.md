# Pulsa

Un concurso para jugar en casa: **la tele es el plató y los móviles son los mandos**. Se escanea un QR, se pone un nombre y en menos de un minuto se está jugando. Sin cuentas y sin instalar nada en los móviles.

### [▶ Jugar ahora](https://jmgo93.github.io/pulsa/)

Abre el enlace en la tele o en el ordenador conectado a ella, elige **Esta es la tele** y escanead el QR.

![La tele en la sala, con el QR y los jugadores](docs/capturas/sala.jpg)

| | |
|---|---|
| ![Pregunta resuelta en la tele](docs/capturas/pregunta.jpg) | ![La escalera en la tele](docs/capturas/escalera.jpg) |
| ![Pregunta con bandera](docs/capturas/bandera.jpg) | ![El podio](docs/capturas/podio.jpg) |

![Los móviles: sala, respuesta, número, pulsador, escalera y resultado](docs/capturas/moviles.jpg)

## Qué trae

- **Cinco juegos.** *Todos a la vez*, con puntos por rapidez y rachas. *Pulsador*, con rebote. *La escalera*, con comodines, escalones seguros y plantarse. *Lluvia rápida*, sin respiro. *Aproxímate*, donde la respuesta es un número y gana quien más se acerca.
- **Veladas** de 5, 15, 30 y 60 minutos, a medida o por sorpresa. Si hay empate al final, pregunta de oro.
- **Por libre o por equipos**, de 2 a 6. Hasta 40 personas.
- **199 preguntas** con voz grabada en español, en once temas y cinco niveles, con 22 banderas. Hay 97 aptas para peques.
- **Tus propias preguntas**, con fotos que pueden empezar borrosas, desde un editor, una hoja de cálculo o un JSON.
- **Preguntas hechas con IA.** Un [asistente](https://jmgo93.github.io/pulsa/editor.html#ia) prepara el prompt paso a paso para ChatGPT, Gemini o la que uses. Se pega la respuesta, se repasa y se manda a la tele desde el móvil.
- **Se instala como una app**, con una guía para cada navegador.
- **Siete formas de leer:** normal, con suspense, a toda velocidad, sin voz…
- **Aguanta los cortes.** Si se recarga la tele, se bloquea un móvil o se reinicia el programa, la partida sigue donde estaba.
- **Quien presenta** ve las soluciones, da puntos y puede escribir órdenes: «más despacio», «10 segundos más», «dale 200 a los verdes».

## Dos formas de jugar

| | En la web | Con servidor en casa |
|---|---|---|
| Para empezar | [Abrir el enlace](https://jmgo93.github.io/pulsa/) | [Descargar el ZIP](https://github.com/jmgo93/pulsa/releases/latest) y seguir [LEEME.md](LEEME.md) |
| Hace falta | Internet en la tele y en los móviles | Un ordenador con Node.js 20 o superior y wifi |
| Sin internet | No | Sí |
| Pulsador | Algo menos fino: cada pulsación viaja por internet | El más preciso |
| Soluciones | Un curioso podría encontrarlas en el código de la página | No salen del ordenador hasta revelarlas |

En la web no hay servidor propio: la página de la tele lleva la partida y habla con los móviles por [intermediarios MQTT públicos](paginas/config.js), con los mensajes cifrados con el código de la sala.

## Para quien programe

```sh
npm ci
npm run compila      # publico + programa (casa) y sitio (web)
npm start            # http://localhost:8080/pantalla
npm test             # reglas, contenido, mesa y 40 móviles a la vez
npm run partida      # una velada entera en un navegador, con cortes
npm run sala         # equipos, editor, imágenes y presentador
npm run pages        # la versión web, con intermediarios que fallan
npm run app          # instalación, asistente de IA y carga desde el móvil
npm run publicada    # la web ya publicada, con los intermediarios de verdad
```

TypeScript estricto, sin `any` y sin framework. El motor (`src/dominio`) es puro: no conoce red, pantalla ni reloj. Cada juego es un archivo en [`src/modos`](src/modos) y nunca decide puntos, que salen todos de [`puntos.ts`](src/dominio/puntos.ts). Lo que ve cada dispositivo sale solo de [`vistas.ts`](src/dominio/vistas.ts), y hay pruebas que comprueban que la solución no se escapa antes de tiempo.

- [Decisiones de arquitectura](docs/decisiones/arquitectura.md) · [versión web](docs/decisiones/pages.md) · [app y preguntas con IA](docs/decisiones/app-e-ia.md) · [juegos y reglas](docs/decisiones/juegos.md)
- [Qué falta y qué no se ha probado](docs/pendiente.md)

Cada cambio en `main` pasa las pruebas y publica la web. Cada etiqueta `v*` crea una versión con el ZIP listo para jugar.

## Procedencia

La voz es sintética: [Piper](https://github.com/rhasspy/piper), modelo `es_ES-davefx-medium`. Las letras son Bowlby One y Figtree (SIL OFL). Música, efectos, dibujos y vídeo de fondo están creados con código para el proyecto. Detalles en [arquitectura.md](docs/decisiones/arquitectura.md#procedencia) y [docs/licencias](docs/licencias).
