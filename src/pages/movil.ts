import { leePreguntas } from '../dominio/validar.ts';
import { creaInstalador, escuchaInstalacion } from '../web/instala.ts';
import { enEsteAparato } from '../web/musica.ts';
import { arrancaMovil } from '../web/principal.ts';
import { registraApp } from './app.ts';
import { leePropias } from './propias.ts';
import { CODIGO, recuerda } from './reciente.ts';
import { EN_SALA, SIN_NADIE, invitado } from './remoto.ts';

escuchaInstalacion();
const codigo = decodeURIComponent(location.hash.slice(1)).toUpperCase();
/* El código puede ser el de una tele que aún espera a quien lleve la partida, o que ya se ha ido a la sala de otro móvil. */
const desvia = (n: number, dato: string): boolean => {
  if (n === SIN_NADIE) location.replace(`lleva.html#${codigo}`);
  else if (n === EN_SALA && CODIGO.test(dato) && dato !== codigo) location.replace(`movil.html#${dato}`);
  else return false;
  return true;
};
if (CODIGO.test(codigo)) arrancaMovil({
  tubo: invitado(codigo, desvia).tubo, codigo, inicio: './', instalador: creaInstalador,
  propias: { lee: () => leePreguntas(leePropias(), 'sala', true).buenas, crear: 'editor.html#ia' },
  canciones: enEsteAparato,
  alEntrar: (dentro) => recuerda(dentro ? codigo : null),
});
else location.replace('./');
window.addEventListener('hashchange', () => location.reload());
registraApp();
