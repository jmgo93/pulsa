import '../web/compatible.ts';
import { tuboLocal } from '../web/conexion.ts';
import { T } from '../web/textos.ts';
import { arrancaPantalla } from './principal.ts';
import { vozServidor } from './sonido.ts';

arrancaPantalla({ tubo: tuboLocal, enlace: (url, codigo) => `${url}/j/${codigo}`, rotulo: (url) => url.replace('http://', ''), aviso: () => null, voz: vozServidor, imagen: (id) => `/imagen/${id}`, editor: location.hostname === 'localhost' ? '/editor' : null, quienPuede: T.pantalla.misma });
