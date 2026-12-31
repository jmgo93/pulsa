import '../web/compatible.ts';
import { tuboLocal } from '../web/conexion.ts';
import { T } from '../web/textos.ts';
import { arrancaPantalla } from './principal.ts';
import { traeJson } from '../web/trae.ts';
import { vozServidor } from './sonido.ts';

arrancaPantalla({ tubo: tuboLocal, enlace: (url, codigo) => `${url}/j/${codigo}`, rotulo: (url) => url.replace('http://', ''), aviso: () => null, voz: vozServidor, imagen: (id) => `/imagen/${id}`,
  cancionesEnMovil: false,
  canciones: () => traeJson('/musica.json').then((x) => (Array.isArray(x) ? (x as { id: string; nombre: string }[]).map((c) => ({ ...c, abre: () => Promise.resolve(`/musica/${encodeURIComponent(c.id)}`) })) : [])),
  editor: location.hostname === 'localhost' ? '/editor' : null, quienPuede: T.pantalla.misma });
