import { aleatorio } from '../mesa/azar.ts';
import type { Mesa, Extremo } from '../mesa/mesa.ts';
import type { Tubo } from '../web/conexion.ts';
import { creaCanal, leeTrama } from './canal.ts';
import type { Canal, Trama } from './canal.ts';
import { creaCifra } from './cifra.ts';
import type { Cifra } from './cifra.ts';
import { creaRele } from './mqtt.ts';
import type { Rele } from './mqtt.ts';

const RAIZ = 'pulsa/v1';
const SILENCIO_MS = 12_000;
/** Las direcciones están en `config.js`, para poder cambiarlas sin compilar. */
export const reles = (): readonly string[] => (window as Window & { PULSA_RELES?: string[] }).PULSA_RELES ?? [];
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
  setInterval(() => Object.keys(clientes).forEach((c) => { const x = clientes[c]; if (x) { if (Date.now() - x.ultimo > SILENCIO_MS) fuera(c, 4000); else x.canal.repasa(); } }), 300);
  rele = creaRele(reles(), `${RAIZ}/${cifra.sala}/t`, (b) => { cifra.abre(b).then((x) => { const t = leeTrama(x); if (t) recibe(t); }, () => undefined); });
  return rele;
};

/** El móvil: cada llamada abre una conexión nueva sobre el mismo intermediario. */
export const invitado = (codigo: string): { readonly tubo: () => Tubo; readonly vivos: () => number } => {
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
    const acaba = (codigoFin: number): void => {
      if (x.readyState === 3) return;
      x.readyState = 3;
      if (turno) clearInterval(turno);
      window.removeEventListener('pagehide', adios);
      if (codigoFin) x.onclose?.({ code: codigoFin });
    };
    const adios = (): void => { manda('x', 0, ''); };
    const x: Tubo = { readyState: 0, send: canal.manda, close: () => { adios(); acaba(0); }, onopen: null, onmessage: null, onclose: null };
    oye = (t) => {
      if (t.c !== c || x.readyState === 3) return;
      if (t.t === 'A') { if (x.readyState === 0) { x.readyState = 1; x.onopen?.(); } }
      else if (t.t === 'p') { if (!vistas[t.d]) { vistas[t.d] = true; manda('q', 0, t.d); } }
      else if (t.t === 'x') acaba(t.n || 4000);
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
