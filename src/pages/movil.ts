import { arrancaMovil } from '../web/principal.ts';
import { invitado } from './remoto.ts';

const codigo = decodeURIComponent(location.hash.slice(1)).toUpperCase();
if (/^[A-Z]{6}$/.test(codigo)) arrancaMovil({ tubo: invitado(codigo).tubo, codigo, inicio: './' });
else location.replace('./');
window.addEventListener('hashchange', () => location.reload());
