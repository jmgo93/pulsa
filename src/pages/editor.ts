import { arrancaEditor } from '../editor/principal.ts';
import { GUARDADAS, leePropias } from './propias.ts';

void arrancaEditor({ lee: () => Promise.resolve(leePropias()), guarda: (x) => new Promise((si) => { localStorage.setItem(GUARDADAS, JSON.stringify(x)); si(); }), volver: 'pantalla.html' });
