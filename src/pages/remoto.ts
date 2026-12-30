import { aleatorio } from '../mesa/azar.ts';
import type { Mesa, Extremo } from '../mesa/mesa.ts';
import type { Tubo } from '../web/conexion.ts';
import { creaCanal, leeTrama } from './canal.ts';
import type { Canal, Trama } from './canal.ts';
import { creaCifra } from './cifra.ts';
import type { Cifra } from './cifra.ts';
import { creaRele } from './mqtt.ts';
import type { Rele } from './mqtt.ts';
import { CODIGO } from './reciente.ts';

const RAIZ = 'pulsa/v1';
const SILENCIO_MS = 12_000;
/** La tele espera a que un móvil lleve la partida, o ya tiene sala: en ese caso, el dato es su código. */
export const SIN_NADIE = 4410;
export const EN_SALA = 4411;
/** Las direcciones están en `config.js`, para poder cambiarlas sin compilar. */
export const reles = (): readonly string[] => (window as Window & { PULSA_RELES?: string[] }).PULSA_RELES ?? [];
/** Aviso para la tele cuando no hay camino hasta los móviles. Al empezar se le da un margen para conectar. */
export const avisoDeRed = (): { readonly aviso: () => string | null; readonly vigila: (r: { readonly vivos: () => number }) => void } => {
  let vivos = (): number => 0;
  const nacida = Date.now();
  return { vigila: (r) => { vivos = r.vivos; }, aviso: () => (vivos() > 0 || Date.now() - nacida < 9000 ? null : reles().length ? 'Sin conexión con los móviles. Reintentando…' : 'Falta config.js') };
};
const publicador = (cifra: Cifra, rele: () => Rele | null) => (tema: string, t: Trama): void => { void cifra.cierra(t).then((b) => rele()?.publica(`${RAIZ}/${cifra.sala}/${tema}`, b)); };

/** La tele: recibe a los móviles y se los entrega a la mesa, que corre en esta misma página. */
export const anfitriona = async (mesa: Mesa): Promise<Rele> => {
  const cifra = await creaCifra(mesa.codigo());
  type Cliente = { readonly extremo: Extremo; readonly canal: Canal; readonly ecos: Record<string, true>; ultimo: number; vivo: boolean };
  const clientes: Record<string, Cliente> = {};
  let rele: Rele | null = null;
  const publica = publicador(cifra, () => rele);

  const fuera = (c: string, codigo: number): void => {
    const x = clientes[c];
    if (!x) return;
    delete clientes[c];
    x.vivo = false;
    publica(`m/${c.split('.')[0] ?? ''}`, { c, t: 'x', n: codigo, d: '' });
    setTimeout(x.extremo.fin, 0);
  };
  const acepta = (c: string): Cliente => {
    const tema = `m/${c.split('.')[0] ?? ''}`;
    const manda = (t: Trama['t'], n: number, d: string): void => publica(tema, { c, t, n, d });
    const ecos: Record<string, true> = {};
    let x: Cliente | null = null;
    const canal = creaCanal(manda, (texto) => x?.extremo.mensaje(texto));
    const extremo = mesa.conecta({ abierto: () => x === null || x.vivo, envia: canal.manda, sonda: (m) => { ecos[m] = true; manda('p', 0, m); }, cierra: (n) => fuera(c, n) });
    x = { extremo, canal, ecos, ultimo: Date.now(), vivo: true };
    clientes[c] = x;
    return x;
  };
  const recibe = (t: Trama): void => {
    const x = clientes[t.c] ?? (t.t === 'a' && Object.keys(clientes).length < 60 ? acepta(t.c) : null);
    if (!x) { if (t.t !== 'x' && t.t !== 'a') publica(`m/${t.c.split('.')[0] ?? ''}`, { c: t.c, t: 'x', n: 4000, d: '' }); return; }
    x.ultimo = Date.now();
    if (t.t === 'a') publica(`m/${t.c.split('.')[0] ?? ''}`, { c: t.c, t: 'A', n: 0, d: '' });
    else if (t.t === 'q') { if (x.ecos[t.d]) { delete x.ecos[t.d]; x.extremo.eco(t.d); } }
    else if (t.t === 'x') fuera(t.c, 4000);
    else x.canal.recibe(t);
  };
  let antes = Date.now();
  setInterval(() => {
    /* Si esta página ha estado congelada, el silencio era suyo: se da otra oportunidad a todos. */
    const parada = Date.now() - antes > 3000;
    antes = Date.now();
    if (parada) Object.keys(clientes).forEach((c) => { const x = clientes[c]; if (x) x.ultimo = antes; });
    Object.keys(clientes).forEach((c) => { const x = clientes[c]; if (x) { if (Date.now() - x.ultimo > SILENCIO_MS) fuera(c, 4000); else x.canal.repasa(); } });
  }, 300);
  rele = creaRele(reles(), `${RAIZ}/${cifra.sala}/t`, (b) => { cifra.abre(b).then((x) => { const t = leeTrama(x); if (t) recibe(t); }, () => undefined); });
  return rele;
};

/** El móvil: cada llamada abre una conexión nueva sobre el mismo intermediario. `desvia` devuelve `true` si se va a otra página. */
export const invitado = (codigo: string, desvia: (codigo: number, dato: string) => boolean = () => false): { readonly tubo: () => Tubo; readonly vivos: () => number } => {
  const yo = aleatorio(10).replace(/\./g, '_');
  let cuenta = 0;
  let rele: Rele | null = null;
  let oye: ((t: Trama) => void) | null = null;
  const lista = creaCifra(codigo).then((cifra) => {
    rele = creaRele(reles(), `${RAIZ}/${cifra.sala}/m/${yo}`, (b) => { cifra.abre(b).then((x) => { const t = leeTrama(x); if (t && oye) oye(t); }, () => undefined); });
    return publicador(cifra, () => rele);
  });
  const tubo = (): Tubo => {
    const c = `${yo}.${(cuenta += 1)}`;
    let publica: ((tema: string, t: Trama) => void) | null = null;
    const vistas: Record<string, true> = {};
    const manda = (t: Trama['t'], n: number, d: string): void => { if (publica) publica('t', { c, t, n, d }); };
    const canal = creaCanal(manda, (d) => x.onmessage?.({ data: d }));
    const inicio = Date.now();
    let turno: ReturnType<typeof setInterval> | null = null;
    const acaba = (codigoFin: number, dato = ''): void => {
      if (x.readyState === 3) return;
      x.readyState = 3;
      if (turno) clearInterval(turno);
      window.removeEventListener('pagehide', adios);
      if (codigoFin && !desvia(codigoFin, dato)) x.onclose?.({ code: codigoFin, dato });
    };
    const adios = (): void => { manda('x', 0, ''); };
    const x: Tubo = { readyState: 0, send: canal.manda, close: () => { adios(); acaba(0); }, onopen: null, onmessage: null, onclose: null };
    oye = (t) => {
      if (t.c !== c || x.readyState === 3) return;
      if (t.t === 'A') { if (x.readyState === 0) { x.readyState = 1; x.onopen?.(); } }
      else if (t.t === 'p') { if (!vistas[t.d]) { vistas[t.d] = true; manda('q', 0, t.d); } }
      else if (t.t === 'x') acaba(t.n || 4000, t.d);
      else canal.recibe(t);
    };
    window.addEventListener('pagehide', adios);
    void lista.then((p) => {
      publica = p;
      let vuelta = 0;
      turno = setInterval(() => {
        if (x.readyState === 1) canal.repasa();
        else if (vuelta++ % 3 === 0 && rele && rele.vivos() > 0) manda('a', 0, '');
        if (x.readyState === 0 && Date.now() - inicio > 12_000) acaba(rele && rele.vivos() > 0 ? 4404 : 4405);
      }, 300);
    }, () => acaba(4405));
    return x;
  };
  return { tubo, vivos: () => rele?.vivos() ?? 0 };
};

const casilla = (c: string): string => `m/${c.split('.')[0] ?? ''}`;
/**
 * Una tele sin partida: enseña un código y espera. A los móviles que llegan les dice que falta quien la lleve;
 * el primero que la llama a su sala se la queda, y a los demás los manda a esa misma sala.
 */
export const enEspera = async (codigo: string, alLlamar: (sala: string) => void): Promise<Rele> => {
  const cifra = await creaCifra(codigo);
  let rele: Rele | null = null;
  let sala = '';
  const publica = publicador(cifra, () => rele);
  rele = creaRele(reles(), `${RAIZ}/${cifra.sala}/t`, (b) => {
    cifra.abre(b).then((x) => {
      const t = leeTrama(x);
      if (!t || (t.t !== 'a' && t.t !== 'l')) return;
      if (t.t === 'l' && !sala && CODIGO.test(t.d)) { sala = t.d; alLlamar(sala); }
      publica(casilla(t.c), { c: t.c, t: 'x', n: sala ? EN_SALA : SIN_NADIE, d: sala });
    }, () => undefined);
  });
  return rele;
};

const LLAMADA_MS = 12_000;
/** El móvil que lleva la partida llama a una tele que espera. Devuelve la sala en la que está esa tele, o nada si no contesta. */
export const llama = async (codigo: string, sala: string): Promise<string | null> => {
  const cifra = await creaCifra(codigo);
  const c = `${aleatorio(10)}.1`;
  return new Promise((si) => {
    let rele: Rele | null = null;
    const publica = publicador(cifra, () => rele);
    const acaba = (r: string | null): void => { clearInterval(turno); clearTimeout(plazo); rele?.cierra(); si(r); };
    rele = creaRele(reles(), `${RAIZ}/${cifra.sala}/${casilla(c)}`, (b) => { cifra.abre(b).then((x) => { const t = leeTrama(x); if (t && t.c === c && t.t === 'x' && t.n === EN_SALA) acaba(t.d); }, () => undefined); });
    const turno = setInterval(() => publica('t', { c, t: 'l', n: 0, d: sala }), 500);
    const plazo = setTimeout(() => acaba(null), LLAMADA_MS);
  });
};

/** La tele también es cliente de su propia mesa, sin salir de la página. */
export const tuboInterno = (mesa: Mesa) => (): Tubo => {
  const x: Tubo = { readyState: 0, send: () => undefined, close: () => { x.readyState = 3; extremo.fin(); }, onopen: null, onmessage: null, onclose: null };
  const extremo: Extremo = mesa.conecta({
    abierto: () => x.readyState === 1,
    envia: (d) => { setTimeout(() => x.onmessage?.({ data: d }), 0); },
    sonda: (m) => { setTimeout(() => extremo.eco(m), 0); },
    cierra: (code) => { x.readyState = 3; setTimeout(() => { extremo.fin(); x.onclose?.({ code }); }, 0); },
  });
  x.send = (d) => extremo.mensaje(d);
  setTimeout(() => { x.readyState = 1; x.onopen?.(); }, 0);
  return x;
};
