/** La tele lleva la partida: la mesa corre en esta misma página y los móviles se conectan a ella. */
import '../web/compatible.ts';
import { arrancaPantalla } from '../pantalla/principal.ts';
import { T } from '../web/textos.ts';
import { montaCasa } from './anfitrion.ts';
import { enlaceDe, rotuloDe } from './direccion.ts';
import { anfitriona, avisoDeRed, tuboInterno } from './remoto.ts';

const arranca = async (): Promise<void> => {
  const { mesa, voz, adelanta } = await montaCasa();
  adelanta();
  const red = avisoDeRed();
  arrancaPantalla({
    tubo: tuboInterno(mesa), voz, imagen: (id) => mesa.imagen(id) ?? '',
    enlace: enlaceDe, rotulo: rotuloDe, quienPuede: T.pantalla.cualquiera, editor: 'editor.html', aviso: red.aviso,
  });
  red.vigila(await anfitriona(mesa));
};
arranca().catch((e: unknown) => { const p = document.getElementById('plato'); if (p) p.textContent = `No se ha podido cargar el juego (${e instanceof Error ? e.message : 'error'}). Recarga la página.`; });
