import { tuboLocal } from '../web/conexion.ts';
import { T } from '../web/textos.ts';
import { arrancaPantalla } from './principal.ts';
import { vozServidor } from './sonido.ts';

arrancaPantalla({ tubo: tuboLocal, enlace: (url, codigo) => `${url}/j/${codigo}`, rotulo: (url) => url.replace('http://', ''), aviso: () => null, voz: vozServidor, quienPuede: T.pantalla.misma });
