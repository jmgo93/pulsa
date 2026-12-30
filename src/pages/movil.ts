import { leePreguntas } from '../dominio/validar.ts';
import { creaInstalador, escuchaInstalacion } from '../web/instala.ts';
import { arrancaMovil } from '../web/principal.ts';
import { registraApp } from './app.ts';
import { leePropias } from './propias.ts';
import { CODIGO, recuerda } from './reciente.ts';
import { invitado } from './remoto.ts';

escuchaInstalacion();
const codigo = decodeURIComponent(location.hash.slice(1)).toUpperCase();
if (CODIGO.test(codigo)) arrancaMovil({
  tubo: invitado(codigo).tubo, codigo, inicio: './', instalador: creaInstalador,
  propias: { lee: () => leePreguntas(leePropias(), 'sala', true).buenas, crear: 'editor.html#ia' },
  alEntrar: (dentro) => recuerda(dentro ? codigo : null),
});
else location.replace('./');
window.addEventListener('hashchange', () => location.reload());
registraApp();
