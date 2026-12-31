# La partida en un móvil y teles antiguas · 31 de diciembre de 2026

## Quién lleva la partida
La mesa (`src/mesa`) puede correr en tres sitios con el mismo código: el programa de casa, la página de la tele o **la página de un móvil**. En este último caso la tele solo enseña.

| Forma | Página de la tele | Cuándo conviene |
|---|---|---|
| Emparejar | `tele.html` | La tele tiene navegador, aunque sea viejo o flojo |
| Duplicar el móvil | Ninguna: el móvil dibuja la imagen y se comparte con AirPlay, Smart View o Enviar pantalla | La tele no tiene navegador o no puede con el juego |

- **La tele enseña el código y el móvil lo escanea**, no al revés: escribir una dirección larga con el mando es lo peor de una tele. El código de espera solo sirve para emparejarse; al conectar, sale el de la sala.
- **El mismo código vale en la portada, en el QR y en «Conectar la tele».** Si alguien que solo quiere jugar escanea una tele que aún espera, el móvil le pregunta si la lleva; si dice que no, entra solo en cuanto otro la lleve.
- **Quien decide llevar la partida deja de escuchar a la tele como invitado.** Si no, una respuesta atrasada («ya estoy en una sala») lo mandaba a su propia sala como jugador y la partida se quedaba sin nadie. Una prueba retiene esa respuesta a propósito.
- **Al bloquear el móvil, la partida se para sola** (pausa `dormido`) antes de que el sistema congele la página, y sigue al volver. Nadie pierde su turno. Es el precio de no tener servidor: con el móvil bloqueado no hay nada que haga avanzar el juego.
- **Dos pestañas no llevan la misma partida:** se la queda la última que se abre.
- **Con el móvil duplicado, lo que marca su dueño lo ve toda la sala.** Por eso en ese modo no se distingue la opción elegida, ni la trola votada, y las cifras, las apuestas y lo que se escribe salen con puntos. Una prueba compara el estilo de lo marcado con el de lo demás.
- **Las fotos y las voces:** la tele emparejada baja las voces de la web y pide al móvil las fotos de sus preguntas, a trozos.

Descartado:
- **Chromecast y Presentation API.** Chrome para Android ya no deja mandar una página cualquiera a un Chromecast, y un receptor propio obliga a registrarse en Google y no sirve para las demás teles.
- **WebRTC**, por lo mismo que en la [versión web](pages.md).

## Teles antiguas
Una tele inteligente se queda con el navegador del año en que se fabricó:

| Tele | Motor |
|---|---|
| LG webOS 3 (2016-17), 4 (2018-19), 5 (2020) | Chromium 38, 53, 68 |
| Samsung 2017, 2018, 2019, 2020 | Chromium 47, 56, 63, 69 |
| Samsung 2015-16 y LG de 2014-15 | WebKit o Chromium anterior: **sin probar** |

Fuentes: [LG](https://webostv.developer.lge.com/develop/specifications/web-api-and-web-engine) y [Samsung](https://developer.samsung.com/smarttv/develop/specifications/web-engine-specifications.html).

El suelo es **Chromium 38**. Solo las páginas de la tele bajan tanto; los móviles se quedan en Chrome 80 y Safari 14.1.

- **ES5:** esbuild ya no escribe algo tan antiguo, así que junta el código, SWC lo traduce y esbuild lo encoge. `core-js` pone solo lo que falta.
- **Estilos sin variables:** se sustituyen por su valor al compilar. Las rejillas tienen alternativa con cajas flexibles.
- **Cifrado:** Chromium 38 no tiene PBKDF2 y pide los algoritmos como objetos. Si falta, lo calcula `src/web/pbkdf2.ts` en trozos de 40 ms, con el mismo resultado; una prueba lo compara con el de Node.
- **Letra:** Chromium 38 dice que entiende WOFF2, pero es un borrador anterior al definitivo. Se ofrece también en WOFF, que las teles nuevas no llegan a bajar.
- **Sin `fetch`** (`src/web/trae.ts` usa XMLHttpRequest) y sin `AudioContext.resume`.
- **Si aun así no puede,** la página lo dice y manda a duplicar el móvil o usar un cable, en vez de quedarse en negro.

Se prueba con los Chromium de esas fechas de verdad, no con un navegador nuevo que finge: `npm run antigua`.
