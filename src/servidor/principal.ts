import { spawn } from 'node:child_process';
import { readFileSync, readdirSync } from 'node:fs';
import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { dirname, extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { MAX_IMAGEN, esLejana } from '../dominio/validar.ts';
import { creaMesa } from '../mesa/mesa.ts';
import { busca, fonotecaDe } from '../mesa/voces.ts';
import { almacen, cargaPaquetes, cargaVoz, creaPropias } from './archivos.ts';
import { mantenDespierto } from './despierto.ts';
import { traeFoto } from './fotos.ts';
import { creaMusica } from './musica.ts';
import { direcciones, direccionesClaras } from './red.ts';

const RAIZ = process.env.PULSA_RAIZ ?? join(dirname(fileURLToPath(import.meta.url)), '..');
const PUBLICO = join(RAIZ, 'publico');
const TIPOS: Readonly<Record<string, string>> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.woff2': 'font/woff2', '.woff': 'font/woff', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.svg': 'image/svg+xml' };

/** Solo se sirve lo que ya está en memoria: ninguna ruta de fuera llega al disco. */
const estaticos = new Map(readdirSync(PUBLICO).filter((f) => TIPOS[extname(f)]).map((f): readonly [string, { cuerpo: Buffer; tipo: string }] => [`/${f}`, { cuerpo: readFileSync(join(PUBLICO, f)), tipo: TIPOS[extname(f)] ?? '' }]));
const { indice, lee: leeVoz } = cargaVoz(join(RAIZ, 'voz'));
const DATOS = process.env.PULSA_DATOS ?? join(RAIZ, 'datos');

const { buenas: deSerie, errores } = cargaPaquetes(join(RAIZ, 'paquetes'));
errores.forEach((e) => console.warn('  Aviso ·', e));
const propias = creaPropias(DATOS);
const musica = creaMusica(DATOS);
let banco = [...deSerie, ...propias.buenas()];

let puerto = Number(process.env.PUERTO ?? 8080);
const mesa = creaMesa({ fonoteca: fonotecaDe(indice), banco: () => banco, almacen: almacen(DATOS), urls: () => direcciones().map((ip) => `http://${ip}:${puerto}`) });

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

const texto = (res: ServerResponse, estado: number, cuerpo: string, tipo = 'text/plain; charset=utf-8'): void => void res.writeHead(estado, { 'content-type': tipo, 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }).end(cuerpo);

const imagen = (req: IncomingMessage, res: ServerResponse, datos: string): void => {
  /* Una foto de internet la baja este ordenador: la tele puede ser demasiado antigua para entenderse con esa web. */
  if (esLejana(datos)) return void traeFoto(datos).then((f) => (f ? envia(req, res, f.cuerpo, f.tipo, 'no-store') : void res.writeHead(302, { location: datos, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' }).end()));
  const m = /^data:(image\/[a-z+]+)[^,]*?(;base64)?,(.*)$/s.exec(datos);
  if (!m) return texto(res, 404, 'No existe');
  res.setHeader('content-security-policy', "default-src 'none'; style-src 'unsafe-inline'; sandbox");
  envia(req, res, m[2] ? Buffer.from(m[3] ?? '', 'base64') : Buffer.from(decodeURIComponent(m[3] ?? '')), m[1] ?? '', 'no-store');
};

/** El editor enseña las soluciones, así que solo se abre en el propio ordenador del juego, nunca desde un móvil de la wifi. */
const esDeCasa = (req: IncomingMessage): boolean => /^(::1|127\.\d+\.\d+\.\d+|::ffff:127\.\d+\.\d+\.\d+)$/.test(req.socket.remoteAddress ?? '') && /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(req.headers.host ?? '');
const MAX_PROPIAS = 60 * MAX_IMAGEN;
const guardaPropias = (req: IncomingMessage, res: ServerResponse): void => {
  /* Otra web abierta en este ordenador no puede escribir aquí. */
  if (req.headers.origin !== `http://${req.headers.host ?? ''}`) return texto(res, 403, 'No permitido');
  const trozos: Buffer[] = [];
  let bytes = 0;
  req.on('data', (b: Buffer) => { bytes += b.length; if (bytes > MAX_PROPIAS) { texto(res, 413, 'Demasiado grande'); req.destroy(); } else trozos.push(b); });
  req.on('end', () => {
    if (res.writableEnded) return;
    try {
      const malas = propias.guarda(JSON.parse(Buffer.concat(trozos).toString('utf8')) as unknown);
      banco = [...deSerie, ...propias.buenas()];
      texto(res, 200, JSON.stringify({ guardadas: propias.buenas().length, errores: malas }), 'application/json');
    } catch { texto(res, 400, 'No se ha podido guardar'); }
  });
};

/** Solo quien lleva el mando añade o quita canciones. La cabecera propia impide que lo haga otra web abierta en el mismo navegador. */
const tocaMusica = (req: IncomingMessage, res: ServerResponse, id: string): void => {
  const testigo = req.headers['x-testigo'];
  if (typeof testigo !== 'string' || !mesa.esMando(testigo)) { req.resume(); return texto(res, 403, 'Solo quien lleva el mando'); }
  if (req.method === 'DELETE') return texto(res, musica.quita(id) ? 200 : 404, '');
  const trozos: Buffer[] = [];
  let bytes = 0;
  req.on('data', (b: Buffer) => { bytes += b.length; if (bytes <= musica.maximo) trozos.push(b); else if (!res.writableEnded) { texto(res, 413, 'pesa demasiado'); req.destroy(); } });
  req.on('end', () => { if (res.writableEnded) return; const r = musica.guarda(id, Buffer.concat(trozos)); if ('id' in r) texto(res, 200, r.id); else texto(res, 415, r.fallo); });
};
/** Lo que venga mal escrito en la dirección no puede tumbar el programa. */
const descifra = (x: string): string => { try { return decodeURIComponent(x); } catch { return ''; } };

const servidor = createServer((req, res) => {
  const ruta = (req.url ?? '/').split('?')[0] ?? '/';
  if (ruta === '/salud') return void res.writeHead(200, { 'content-type': 'text/plain' }).end('pulsa');
  const clip = /^\/voz\/([\w-]{12})$/.exec(ruta)?.[1];
  const donde = clip ? busca(indice, mesa.clip(clip) ?? '') : null;
  const grabacion = donde ? leeVoz(donde) : null;
  if (grabacion) return envia(req, res, grabacion, 'audio/mpeg', 'no-store');
  const foto = /^\/imagen\/([\w-]{12})$/.exec(ruta)?.[1];
  if (foto) return imagen(req, res, mesa.imagen(foto) ?? '');
  if (ruta === '/musica.json') return texto(res, 200, JSON.stringify(musica.lista()), 'application/json');
  if (ruta.startsWith('/musica/')) {
    const id = descifra(ruta.slice(8));
    if (req.method === 'PUT' || req.method === 'DELETE') return tocaMusica(req, res, id);
    return musica.sirve(req, res, id) ? undefined : texto(res, 404, 'No existe');
  }
  if (ruta === '/editor' || ruta === '/editor.html' || ruta === '/mis-preguntas') {
    if (!esDeCasa(req)) return texto(res, 403, 'El editor solo se abre en el ordenador donde está el juego: http://localhost');
    if (ruta === '/mis-preguntas') return req.method === 'PUT' ? guardaPropias(req, res) : texto(res, 200, propias.texto(), 'application/json');
  }
  const pagina = ruta === '/pantalla' ? '/pantalla.html' : ruta === '/editor' ? '/editor.html' : ruta === '/' || /^\/j\/[A-Za-z]{4}$/.test(ruta) ? '/movil.html' : ruta;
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
  const ips = direccionesClaras();
  console.log(`\n  PULSA está en marcha · ${banco.length} preguntas\n\n  Pantalla en este equipo:  http://localhost:${puerto}/pantalla\n  Tus propias preguntas:    http://localhost:${puerto}/editor`);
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
