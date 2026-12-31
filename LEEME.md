# Pulsa · cómo jugar

> Este es el juego con servidor en casa, que funciona sin internet. También se puede jugar en la web, sin instalar nada: https://jmgo93.github.io/pulsa/

## Primera vez
1. Descomprime el ZIP entero en una carpeta (no lo abras desde dentro del ZIP).
2. Instala Node.js, versión LTS, desde https://nodejs.org. Es gratis y solo se hace una vez.
3. Abre el juego:
   - **Windows:** doble clic en `INICIAR.bat`.
   - **Mac:** clic derecho en `iniciar.command` > Abrir.
   - **Linux:** `./iniciar.sh`
4. Si Windows pregunta por el cortafuegos, marca **Redes privadas** y pulsa **Permitir acceso**.

Se abre la pantalla del juego en el navegador. No cierres la ventana negra mientras juegas.

## Ponerlo en la tele
| Forma | Qué hacer |
|---|---|
| **Cable HDMI (recomendada)** | Conecta el ordenador a la tele y deja ahí la pantalla del juego |
| **Navegador de la tele** | Escribe la dirección que sale en la ventana negra, por ejemplo `http://192.168.1.20:8080/pantalla` |
| **Proyectar la pantalla** | Envía la pantalla del ordenador a la tele. El sonido puede ir con retraso |

Después pulsa **Encender el plató** (OK en el mando de la tele, Intro o clic). Ese toque activa el sonido y la protección contra el apagado.

## Jugar
Cada persona escanea el QR, elige nombre y personaje, y entra. **Quien entra primero lleva el mando:** elige partida, equipos y voz, y pulsa **Empezar**. En **Más** están el volumen, repetir, anular y ceder el mando.

| Juego | Cómo se gana |
|---|---|
| **Todos a la vez** | Cuatro respuestas. Cuanto antes se acierta, más puntos; los aciertos seguidos suman racha |
| **Pulsador** | Contesta quien pulsa primero, aunque la voz no haya acabado. Si falla, los demás pueden pulsar |
| **Aproxímate** | La respuesta es un número. Puntúan quienes más se acercan, y clavarlo da 500 más |
| **Lluvia rápida** | Preguntas encadenadas. 200 puntos por acierto |
| **La trola** | Cada cual escribe una respuesta falsa. Luego se vota la buena: 1.000 puntos por acertar y 500 por cada persona que pica con la tuya |
| **Pásale la bomba** | Solo contesta quien la tiene. Si acierta, la pasa. Nadie sabe cuándo estalla, y los demás ganan 300 |
| **La apuesta** | Ves el tema y decides cuánto te juegas antes de ver la pregunta. Empiezas con 1.000 de regalo |
| **Último en pie** | Tres vidas. Cada fallo cuesta una, y no contestar también |
| **La escalera** | Cada acierto sube un escalón, 1.000 puntos. Si fallas, caes al último seguro (el 5 o el 10). Puedes plantarte, y tienes tres comodines. Quien cae o se planta sigue jugando desde la grada |

Las veladas duran unos 5, 15, 30 o 60 minutos. **A medida** deja elegir cuántas preguntas hay de cada juego. Con **Mezclar los juegos** salen salteados, en vez de uno detrás de otro. Si dos empatan en cabeza, lo decide una pregunta de oro.

**De qué se pregunta** se elige en la sala, en **Qué preguntamos**: temas, años, dificultad y con o sin fotos. Todo se puede combinar, por ejemplo cine de los 80 y los 90, difícil. El móvil dice cuántas preguntas quedan.

**Por equipos**, el marcador suma la media de cada equipo, así que da igual si uno tiene más gente. En el pulsador contesta uno por todos.

**Para presentar sin jugar**, marca **Solo presento** en la sala. Verás las soluciones y podrás dar o quitar puntos. En **Más** se pueden escribir órdenes: «más despacio», «con suspense las dos siguientes», «quita diez segundos», «dale 200 a los verdes», «anula la pregunta».

## Fotos de internet
Hay más de mil preguntas con foto de Wikimedia. Las trae el ordenador del juego, así que necesita internet. Sin conexión se juega igual: salen preguntas sin foto. El autor y la licencia aparecen al decir la respuesta, y la lista completa está en `http://localhost:8080/fotos.html`.

## La música
En la sala, dentro de **Música**, quien lleva el mando elige:

- **La del juego.**
- **Mis canciones:** añade MP3, M4A u OGG desde el móvil, o cópialos en la carpeta `datos/musica`.
- **YouTube o un enlace:** pega la dirección de un vídeo o de una lista. El vídeo se ve en una esquina de la tele, porque YouTube no permite esconderlo, y puede llevar anuncios. También vale un enlace a un archivo de sonido.
- **Sin música.**

La música baja sola mientras habla la voz. Spotify no deja que los juegos usen su música: elige **Sin música** y pon tu lista en la app de Spotify, en un móvil o un altavoz.

## Que no se apague
El juego ya bloquea la suspensión del ordenador y mantiene vídeo en marcha en la pantalla. Lo que **ninguna página web puede cambiar** es la configuración de la tele. Revisa una vez:

- Apagado automático por inactividad (también «apagado tras 4 horas»): desactivado.
- Temporizador de apagado: desactivado.
- Ahorro de energía o modo eco: desactivado, o sin apagado de pantalla.
- Salvapantallas de la tele o del aparato conectado: desactivado.
- Portátil: enchufado y con la tapa abierta.

Los nombres cambian según la marca. Si algo se apaga, la partida se guarda: vuelve a encender, abre `/pantalla` y sigue donde estaba.

## Si algo falla
| Problema | Solución |
|---|---|
| El móvil no abre la página | Comprueba que está en la misma wifi, no en la de invitados ni con datos |
| Sigue sin abrir en Windows | Panel de control > Firewall > Permitir una aplicación > marca Node.js en **Privada** |
| La dirección no es la buena | En la tele, pulsa **¿No conecta? Probar otra dirección** |
| No hay sonido | Pulsa OK o haz clic en la pantalla. Mira también el volumen en **Más** |
| La tele no abre la página | Su navegador es demasiado antiguo: usa el cable HDMI, o juega en https://jmgo93.github.io/pulsa/ con un móvil y duplica su pantalla en la tele |
| Quiero empezar de cero | Cierra el juego y borra `datos/partida.json`. Tus preguntas están en la misma carpeta: no la borres entera |

## Tus propias preguntas
En el ordenador del juego, abre **Mis preguntas y crear con IA** en la primera pantalla, o `http://localhost:8080/editor`. Puedes:

- escribir preguntas de cuatro respuestas o de número;
- poner una foto tuya o buscarla entre las libres de Wikimedia, y hacer que empiece borrosa y se vaya aclarando;
- importar una hoja de cálculo: descarga la **plantilla CSV**, rellénala y súbela;
- cargar un JSON, pegado o en un archivo;
- crearlas con una IA.

Se guardan en `datos/mis-preguntas.json`. En la sala, dentro de **Qué preguntamos**, se elige si salen solo las tuyas o mezcladas. Desde los móviles no se puede abrir el editor, porque enseña las soluciones.

### Con ChatGPT, Gemini u otra IA
1. En **Crear con IA**, contesta a tres pasos: tema, quién juega y cuántas. Si son sobre tu familia, tu clase o tu empresa, cuéntale los datos.
2. Copia o descarga el prompt, pégalo en la IA y envíalo.
3. Copia la respuesta entera y pégala en el último paso. Da igual si trae saludos o texto alrededor.
4. Repásalas: las IA a veces se equivocan. Desmarca las que no te gusten y añade el resto.

Si alguna viene mal, **Copiar el arreglo para la IA** te da el texto para que la corrija. El juego no se conecta con ninguna IA: solo sale de aquí lo que tú copias.

### Desde el móvil
Quien lleva el mando puede cargar un JSON sin tocar el ordenador: en la sala, **Qué preguntamos > Cargar preguntas**. Valen para esa sala, hasta 200, y se quitan desde el mismo sitio. Las que llevan dentro una foto tuya solo se añaden desde el editor.

### A mano
También vale crear un archivo `.json` en `paquetes`. La **primera opción es la correcta**; el juego las baraja.

```json
[{ "texto": "¿Cómo se llama nuestro perro?", "opciones": ["Trufa", "Lolo", "Kira", "Toby"], "tema": "Familia", "anio": 2019, "explicacion": "Llegó en 2019." }]
```

El año (`"anio": 1994` o `"1971-1980"`) sirve para el filtro de años y se puede quitar.

Estas preguntas las lee la voz del navegador, si tiene una en español. Si no, salen solo en texto. Las 5.327 incluidas llevan voz grabada.
