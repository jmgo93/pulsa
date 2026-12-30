/**
 * Trabajador de la app instalada. Siempre intenta la red primero: la tele y los móviles tienen que llevar la misma versión.
 * La copia guardada solo entra si no hay conexión. No toca la página de la tele, ni voces, ni vídeos.
 */
declare const ARCHIVOS: readonly string[];
declare const VERSION: string;
type ConEspera = Event & { waitUntil: (p: Promise<unknown>) => void };
type Peticion = ConEspera & { readonly request: Request; respondWith: (r: Promise<Response>) => void };
type Trabajador = { readonly registration: { readonly scope: string }; readonly clients: { claim: () => Promise<void> }; skipWaiting: () => Promise<void>; addEventListener: (t: string, f: (e: never) => void) => void };
const yo = self as unknown as Trabajador;

const PREFIJO = 'pulsa-';
const CAJA = `${PREFIJO}${VERSION}`;
const PACIENCIA_MS = 5000;
const deApp = new Set(ARCHIVOS.map((a) => new URL(a, yo.registration.scope).href));

yo.addEventListener('install', (e: ConEspera) => e.waitUntil(caches.open(CAJA).then((c) => c.addAll(ARCHIVOS.map((a) => new Request(a, { cache: 'reload' })))).then(() => yo.skipWaiting())));
/* En github.io, todos los proyectos de una cuenta comparten almacén: solo se borran las cajas propias. */
yo.addEventListener('activate', (e: ConEspera) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k.startsWith(PREFIJO) && k !== CAJA).map((k) => caches.delete(k)))).then(() => yo.clients.claim())));

const sirve = async (url: string): Promise<Response> => {
  const caja = await caches.open(CAJA);
  let plazo: ReturnType<typeof setTimeout> | undefined;
  const red = fetch(url, { cache: 'no-cache' }).then((r) => { if (r.ok) void caja.put(url, r.clone()); return r; });
  const copia = async (): Promise<Response> => (await caja.match(url)) ?? red;
  const tarde = new Promise<Response>((si) => { plazo = setTimeout(() => si(copia()), PACIENCIA_MS); });
  try { return await Promise.race([red, tarde]); } catch { return (await caja.match(url)) ?? Response.error(); } finally { clearTimeout(plazo); }
};
yo.addEventListener('fetch', (e: Peticion) => {
  const url = e.request.url.replace(/[?#].*$/, '');
  if (e.request.method === 'GET' && deApp.has(url)) e.respondWith(sirve(url));
});
