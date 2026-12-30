import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { creaMesa } from '../mesa/mesa.ts';
import { almacen, cargaPreguntas, cargaVoz } from './archivos.ts';
import { mantenDespierto } from './despierto.ts';
import { direcciones } from './red.ts';

const RAIZ = process.env.PULSA_RAIZ ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = join(RAIZ, 'publico');
const TIPOS: Readonly<Record<string, string>> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };

/** Solo se sirve lo que ya está en memoria: ninguna ruta de fuera llega al disco. */
const estaticos = new Map(readdirSync(PUBLICO).filter((f) => TIPOS[extname(f)]).map((f): readonly [string, { cuerpo: Buffer; tipo: string }] => [`/${f}`, { cuerpo: readFileSync(join(PUBLICO, f)), tipo: TIPOS[extname(f)] ?? '' }]));
const voces = new Map(readdirSync(join(PUBLICO, 'voz')).filter((f) => f.endsWith('.mp3')).map((f) => [f, readFileSync(join(PUBLICO, 'voz', f))] as const));

const { banco, errores } = cargaPreguntas(join(RAIZ, 'paquetes'));
errores.forEach((e) => console.warn('  Aviso ·', e));

let puerto = Number(process.env.PUERTO ?? 8080);
const mesa = creaMesa({ fonoteca: cargaVoz(join(PUBLICO, 'voz')), banco, almacen: almacen(process.env.PULSA_DATOS ?? join(RAIZ, 'datos')), urls: () => direcciones().map((ip) => `http://${ip}:${puerto}`) });

const envia = (req: IncomingMessage, res: ServerResponse, cuerpo: Buffer, tipo: string, cache: string): void => {
  const cab = { 'content-type': tipo, 'cache-control': cache, 'accept-ranges': 'bytes', 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer' };
  const m = /^bytes=(\d*)-(\d*)$/.exec(req.headers.range ?? '');
  if (m && (m[1] || m[2])) {
    const desde = m[1] ? Number(m[1]) : Math.max(0, cuerpo.length - Number(m[2]));
    const hasta = m[1] && m[2] ? Math.min(Number(m[2]), cuerpo.length - 1) : cuerpo.length - 1;
    if (desde > hasta) return void res.writeHead(416, { 'content-range': `bytes */${cuerpo.length}` }).end();
    return void res.writeHead(206, { ...cab, 'content-range': `bytes ${desde}-${hasta}/${cuerpo.length}`, 'content-length': hasta - desde + 1 }).end(cuerpo.subarray(desde, hasta + 1));
  }
  res.writeHead(200, { ...cab, 'content-length': cuerpo.length }).end(req.method === 'HEAD' ? undefined : cuerpo);
};

const servidor = createServer((req, res) => {
  const ruta = (req.url ?? '/').split('?')[0] ?? '/';
  if (ruta === '/salud') return void res.writeHead(200, { 'content-type': 'text/plain' }).end('pulsa');
  const clip = /^\/voz\/([\w-]{12})$/.exec(ruta)?.[1];
  const voz = clip ? voces.get(mesa.clip(clip) ?? '') : undefined;
  if (voz) return envia(req, res, voz, 'audio/mpeg', 'no-store');
  const pagina = ruta === '/pantalla' ? '/pantalla.html' : ruta === '/' || /^\/j\/[A-Za-z]{4}$/.test(ruta) ? '/movil.html' : ruta;
  const f = estaticos.get(pagina);
  return f ? envia(req, res, f.cuerpo, f.tipo, 'no-cache') : void res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' }).end('No existe');
});

const wss = new WebSocketServer({ noServer: true, maxPayload: 4096 });
servidor.on('upgrade', (req, socket, cabeza) => {
  const origen = req.headers.origin;
  if (req.url !== '/ws' || (origen !== undefined && origen.replace(/^https?:\/\//, '') !== req.headers.host)) return void socket.destroy();
  wss.handleUpgrade(req, socket, cabeza, (ws) => {
    const x = mesa.conecta({
      abierto: () => ws.readyState === 1,
      envia: (t) => ws.send(t),
      sonda: (m) => ws.ping(m),
      cierra: (c) => (c === 4000 ? ws.terminate() : ws.close(c)),
    });
    ws.on('message', (b) => x.mensaje(String(b)));
    ws.on('pong', (b) => x.eco(String(b)));
    ws.on('error', () => ws.terminate());
    ws.on('close', x.fin);
  });
});

const abre = (url: string): void => {
  if (process.env.PULSA_NO_ABRIR) return;
  const [c, a]: [string, string[]] = process.platform === 'win32' ? ['cmd', ['/c', 'start', '', url]] : process.platform === 'darwin' ? ['open', [url]] : ['xdg-open', [url]];
  spawn(c, a, { stdio: 'ignore', detached: true }).once('error', () => undefined).unref();
};

const despedida = mantenDespierto((si) => console.log(si ? '  Este equipo no se suspenderá mientras el programa siga abierto.\n' : '  AVISO · No he podido bloquear la suspensión de este equipo. Desactívala en los ajustes de energía.\n'));

servidor.on('error', (e: NodeJS.ErrnoException) => {
  if (e.code !== 'EADDRINUSE') throw e;
  void fetch(`http://127.0.0.1:${puerto}/salud`, { signal: AbortSignal.timeout(1500) })
    .then((r) => r.text())
    .catch(() => '')
    .then((t) => {
      if (t === 'pulsa') {
        console.log('  Pulsa ya estaba abierto. Vuelvo a enseñar la pantalla.');
        abre(`http://localhost:${puerto}/pantalla`);
        despedida();
        return process.exit(0);
      }
      puerto += 1;
      servidor.listen(puerto);
    });
});
servidor.on('listening', () => {
  const ips = direcciones();
  console.log(`\n  PULSA está en marcha · ${banco.length} preguntas\n\n  Pantalla en este equipo:  http://localhost:${puerto}/pantalla`);
  ips.forEach((ip) => console.log(`  Pantalla en la tele:      http://${ip}:${puerto}/pantalla`));
  console.log(ips.length ? '\n  No cierres esta ventana mientras juegas.' : '\n  AVISO · No encuentro la red de casa. Conecta este equipo a la wifi.');
  abre(`http://localhost:${puerto}/pantalla`);
});
servidor.listen(puerto);

const adios = (): void => {
  mesa.guardaYa();
  despedida();
  process.exit(0);
};
process.on('SIGINT', adios);
process.on('SIGTERM', adios);
process.on('SIGHUP', adios);
