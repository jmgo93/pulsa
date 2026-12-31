# Preguntas, fotos y música · 31 de diciembre de 2026

## De dónde salen las preguntas
| Fuente | Licencia | Qué se ha hecho |
|---|---|---|
| [Wikidata](https://www.wikidata.org/wiki/Wikidata:Licensing) | CC0 | Con ella se contrasta cada ficha: año, autoría, país, tipo |
| [Wikimedia Commons](https://commons.wikimedia.org/) | La de cada foto | Fotos. Solo dominio público, CC0, CC BY y CC BY-SA, con su autoría |
| [Mintaka](https://github.com/amazon-science/mintaka) | CC BY 4.0 | Descartada: 20.000 preguntas traducidas al español, pero casi todo es de Estados Unidos, la traducción suena rara, no trae respuestas falsas y las buenas vienen en inglés |
| [Open Trivia DB](https://opentdb.com/api_config.php) | CC BY-SA 4.0 | Descartada: en inglés, y obligaría a publicar con su misma licencia lo que se tradujera |

- **Fichas, no preguntas.** `herramientas/fichas/*.txt` dice una vez que «Tiburón» es de Spielberg, de 1975 y de qué va. De cada ficha salen varias preguntas: por la pista, por el año, por quién la hizo, qué va antes.
- **Las fichas y sus pistas las ha escrito una IA**, igual que las preguntas sueltas de `fichas/preguntas`. `contrasta.mjs` busca cada ficha en Wikidata y **si el año, la autoría o el país no cuadran, no da ninguna pregunta**. Las pistas y las preguntas sueltas no se pueden contrastar así, y ninguna persona las ha repasado enteras.
- **Las respuestas falsas se parecen a la buena:** de la misma época, del mismo país o del mismo oficio. Si no, se acierta por descarte.
- **Cinco niveles**, según lo conocida que es la ficha y lo que se pregunta de ella.
- **Consultas:** la búsqueda pública de Wikidata [corta al minuto](https://www.mediawiki.org/wiki/Wikidata_Query_Service/User_Manual), así que se piden los elementos uno a uno por su API, despacio y guardando lo ya pedido.

## Elegir qué se pregunta
- **Temas, años, dificultad y fotos se combinan.** El móvil dice al momento cuántas preguntas quedan y avisa si son pocas.
- **Con años elegidos solo entran preguntas que tienen época.** «¿Cuántas patas tiene una araña?» no es de los 80.
- **Una pregunta puede durar varios años** (`"1980-1988"`) y entra si coincide en alguno.
- **Se evitan dos preguntas de lo mismo** en una partida: la segunda podría dar la respuesta de la primera. Solo pasa si no quedan otras.

## Mezclar juegos
- Los juegos se parten en trozos de pocas preguntas y se reparten. La explicación de cada juego sale solo la primera vez; después basta con su nombre.
- **Lo acumulado sigue:** los escalones, las vidas y el dinero de la apuesta se guardan de un trozo a otro. Cada trozo de la bomba es una bomba entera.
- La escalera cierra la partida: es el juego que más tensión acumula.

## Fotos de internet
- **Se enseñan desde Wikimedia, sin copiarlas.** Son cientos, y así cada una sigue ligada a su autoría. En la tele, el autor y la licencia salen al revelar, porque antes darían pistas. [La lista completa](https://jmgo93.github.io/pulsa/fotos.html) enlaza cada original.
- **Plan B:** la foto se pide antes de su turno. Si no llega, la mesa cambia la pregunta por otra parecida sin foto, sin que se note. A la segunda que falla, dejan de salir.
- **En casa las trae el ordenador del juego**, y la tele las pide con un nombre al azar: no delata la respuesta y sirve para teles que no se entienden con Wikimedia. Solo trae fotos de Wikimedia, para que nadie lo use para pedir otras cosas.
- **Solo los anchos que Wikimedia tiene preparados** ([lista](https://www.mediawiki.org/wiki/Common_thumbnail_sizes)): los demás los rechaza.
- **Cada foto se ha mirado.** Fuera las que llevan el nombre escrito, las que no se reconocen y las que no son libres (`fichas/fotos_malas.txt`).
- **El buscador del editor** usa el de Wikimedia. A veces no da abasto: se reintenta y, si sigue igual, salen las fotos de los artículos que empiezan así.

## Voces
- Las preguntas nuevas llevan voz, **un tomo por tema y un solo ritmo**. Con cuatro ritmos serían más de 200 MB. La tele acelera o frena la grabación sin cambiar el tono (`estira.ts`).
- **La web pide solo el trozo que necesita** de cada tomo; no descarga el tomo entero.
- Las explicaciones de estas preguntas no se leen: salen escritas, con tiempo para leerlas.

## Música
| | Se puede | Por qué |
|---|---|---|
| Sin música | Sí | |
| Canciones propias | Sí | En casa se guardan en `datos/musica`. En la web, en el aparato que las carga: son archivos grandes y no pasan por los intermediarios |
| Un enlace a un MP3 | Sí | Solo `https` |
| YouTube | Sí, a la vista | Exige [un reproductor visible de 200 × 200 píxeles y sin nada encima](https://developers.google.com/youtube/terms/required-minimum-functionality). Va en una esquina y el juego se aparta. No hace falta clave |
| Spotify | **No** | Su [política para desarrolladores](https://developer.spotify.com/policy) prohíbe hacer juegos, «including trivia quizzes». El juego propone quitar su música y poner Spotify aparte |

Baja sola mientras habla la voz. Si algo no suena, vuelve la música del juego y el móvil dice por qué.
