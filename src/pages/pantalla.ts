/** La tele lleva la partida: la mesa corre en esta misma página y los móviles se conectan a ella. */
import '../web/compatible.ts';
import { arrancaPantalla } from '../pantalla/principal.ts';
import { ACEPTA, cancionesDeAqui, guardaAqui } from '../web/canciones.ts';
import { h } from '../web/dom.ts';
import { T } from '../web/textos.ts';
import { montaCasa } from './anfitrion.ts';
import { enlaceDe, rotuloDe } from './direccion.ts';
import { anfitriona, avisoDeRed, tuboInterno } from './remoto.ts';

/** Elegir archivos: en un ordenador sirve; en una tele, casi nunca, y no molesta. */
const botonCanciones = (hecho: () => void): HTMLElement => {
  const campo = h('input', { type: 'file', multiple: true, accept: ACEPTA, change: () => {
    const fs = Array.prototype.slice.call(campo.files ?? []) as File[];
    if (fs.length) guardaAqui(fs).then((n) => { rotulo.textContent = n ? T.musica.guardadas(n) : T.musica.ninguna; hecho(); }, () => { rotulo.textContent = T.musica.ninguna; });
  } }) as HTMLInputElement;
  const rotulo = h('span', {}, T.musica.anade);
  const para = (e: Event): void => e.stopPropagation();
  return h('label.enlace', { click: para, keydown: para }, rotulo, campo);
};

const arranca = async (): Promise<void> => {
  const { mesa, voz, adelanta } = await montaCasa();
  adelanta();
  const red = avisoDeRed();
  arrancaPantalla({
    tubo: tuboInterno(mesa), voz, imagen: (id) => mesa.imagen(id) ?? '',
    enlace: enlaceDe, rotulo: rotuloDe, quienPuede: T.pantalla.cualquiera, editor: 'editor.html', aviso: red.aviso,
    canciones: cancionesDeAqui, cancionesEnMovil: true, guardaCanciones: botonCanciones,
  });
  red.vigila(await anfitriona(mesa));
};
arranca().catch((e: unknown) => { const p = document.getElementById('plato'); if (p) p.textContent = `No se ha podido cargar el juego (${e instanceof Error ? e.message : 'error'}). Recarga la página.`; });
