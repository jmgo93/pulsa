import { arrancaEditor } from './principal.ts';

void arrancaEditor({
  lee: () => fetch('/mis-preguntas').then((r) => (r.ok ? (r.json() as Promise<unknown>) : Promise.reject(new Error(String(r.status))))),
  guarda: (x) => fetch('/mis-preguntas', { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify(x) }).then((r) => (r.ok ? undefined : Promise.reject(new Error(String(r.status))))),
  volver: '/pantalla',
});
