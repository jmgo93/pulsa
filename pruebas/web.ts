/** Lo común de las pruebas de la versión web: un GitHub Pages de mentira e intermediarios que pierden y retrasan. */
import { existsSync, readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import type { Server } from 'node:http';
import { extname, join } from 'node:path';
import { Aedes } from 'aedes';
import { WebSocketServer, createWebSocketStream } from 'ws';

const SITIO = process.env.PULSA_SITIO ?? 'sitio';
const TIPOS: Record<string, string> = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.mp4': 'video/mp4', '.webm': 'video/webm', '.woff2': 'font/woff2', '.woff': 'font/woff' };
/** `config.js` lo pone el servidor y no el navegador: el trabajador de la app pide los archivos por su cuenta. */
export const sirve = (puerto: number, reles: readonly string[]): string => {
  createServer((q, r) => {
    const ruta = decodeURIComponent((q.url ?? '').split('?')[0] ?? '').replace(/^\/pulsa\/$/, '/pulsa/index.html');
    if (ruta === '/pulsa/config.js') return void r.writeHead(200, { 'content-type': 'text/javascript' }).end(`window.PULSA_RELES=${JSON.stringify(reles)}`);
    let a = join(SITIO, ruta.replace('/pulsa/', ''));
    if (!extname(a)) a += '.html';
    if (!ruta.startsWith('/pulsa/') || !existsSync(a)) return void r.writeHead(404).end();
    const datos = readFileSync(a);
    const tipo = TIPOS[extname(a)] ?? 'application/octet-stream';
    /* Como GitHub Pages: los vídeos se pueden pedir a trozos. Sin eso, Chromium 38 no sabe volver al principio. */
    const trozo = tipo.startsWith('video/') ? /^bytes=(\d+)-(\d*)$/.exec(q.headers.range ?? '') : null;
    if (!trozo) return void r.writeHead(200, { 'content-type': tipo, ...(tipo.startsWith('video/') ? { 'accept-ranges': 'bytes' } : {}) }).end(datos);
    const [desde, fin] = [Number(trozo[1]), trozo[2] ? Math.min(Number(trozo[2]), datos.length - 1) : datos.length - 1];
    r.writeHead(206, { 'content-type': tipo, 'accept-ranges': 'bytes', 'content-range': `bytes ${desde}-${fin}/${datos.length}` }).end(datos.subarray(desde, fin + 1));
  }).listen(puerto);
  return `http://localhost:${puerto}/pulsa/`;
};

/** Con `tapon`, a los móviles no les llega nada: sirve para que una respuesta llegue tarde justo cuando más molesta. */
export const trafico = { canales: new Set<string>(), claros: 0, perdidos: 0, todos: 0, tapon: false };
export const intermediario = async (puerto: number, pierde = 0.15): Promise<{ readonly http: Server; readonly corta: () => void }> => {
  const b = await Aedes.createBroker({
    authorizePublish: (_c, p, sigue) => { trafico.canales.add(p.topic); if (/Ana|pregunta|opcion|testigo/.test(String(p.payload))) trafico.claros++; setTimeout(() => sigue(null), 15 + Math.random() * 90); },
    authorizeForward: (_c, p) => { trafico.todos++; if (trafico.tapon && p.topic.includes('/m/')) return null; if (Math.random() < pierde) { trafico.perdidos++; return null; } return p; },
  });
  const http = createServer(); const ws = new WebSocketServer({ server: http });
  ws.on('connection', (s, q) => { const d = createWebSocketStream(s); d.on('error', () => undefined); b.handle(d, q); });
  http.listen(puerto);
  return { http, corta: () => { ws.clients.forEach((c) => c.terminate()); ws.close(); http.close(); } };
};
