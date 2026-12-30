# Pulsa · cómo jugar

> Este es el juego con servidor en casa. Para publicarlo en GitHub Pages usa la carpeta `sitio`, que trae su propio `README.md`.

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
Cada persona escanea el QR, elige nombre y personaje, y entra. **Quien entra primero lleva el mando:** elige partida y voz, y pulsa **Empezar**. En **Más** están el volumen, repetir, anular y ceder el mando.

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
| La tele no abre la página | Su navegador es demasiado antiguo: usa el cable HDMI |
| Quiero empezar de cero | Cierra el juego y borra la carpeta `datos` |

## Añadir preguntas
Crea otro archivo `.json` en `paquetes`. La **primera opción es la correcta**; el juego las baraja.

```json
[{ "texto": "¿Cómo se llama nuestro perro?", "opciones": ["Trufa", "Lolo", "Kira", "Toby"], "tema": "Familia", "explicacion": "Llegó en 2019." }]
```

Estas preguntas las lee la voz del navegador, si tiene una en español. Si no, salen solo en texto. Las 60 incluidas llevan voz grabada.
