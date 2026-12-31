import { tuboLocal } from './conexion.ts';
import { enElServidor } from './musica.ts';
import { arrancaMovil } from './principal.ts';

arrancaMovil({ tubo: tuboLocal, codigo: (/^\/j\/([A-Za-z]{4})$/.exec(location.pathname)?.[1] ?? '').toUpperCase(), inicio: null, instalador: null, propias: null, canciones: enElServidor, alEntrar: () => undefined });
