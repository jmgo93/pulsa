import { arrancaEditor } from '../editor/principal.ts';
import { registraApp } from './app.ts';
import { GUARDADAS, leePropias } from './propias.ts';
import { reciente } from './reciente.ts';

/* Se llega desde la tele, desde el móvil que está en una sala o desde la portada: se vuelve al mismo sitio. */
const deTele = /pantalla\.html/.test(document.referrer);
const sala = deTele ? null : reciente();
void arrancaEditor({
  lee: () => Promise.resolve(leePropias()),
  guarda: (x) => new Promise((si) => { localStorage.setItem(GUARDADAS, JSON.stringify(x)); si(); }),
  volver: deTele ? 'pantalla.html' : sala ? `movil.html#${sala}` : './',
  rotuloVolver: deTele ? 'Volver al juego' : sala ? 'Volver a la sala' : 'Inicio',
  comoJugar: deTele ? 'Saldrán en la próxima partida. En la sala, dentro de «Preguntas», se elige si salen solo estas o mezcladas.' : 'Están guardadas en este aparato. Para jugarlas en la tele, entra en la sala, lleva tú el mando y, en «Preguntas», toca «Cargar preguntas».',
});
registraApp();
