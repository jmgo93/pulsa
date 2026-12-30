/** MQTT 3.1.1 sobre WebSocket, solo lo que hace falta: suscribirse, publicar (QoS 0) y seguir vivo. */
const cod = new TextEncoder();
const dec = new TextDecoder();
const cadena = (s: string): number[] => { const b = cod.encode(s); return [b.length >> 8, b.length & 255, ...Array.from(b)]; };
const largo = (n: number): number[] => { const r: number[] = []; let x = n; do { const b = x % 128; x = Math.floor(x / 128); r.push(x > 0 ? b | 128 : b); } while (x > 0); return r; };
const paquete = (tipo: number, cuerpo: readonly number[], carga?: Uint8Array): Uint8Array<ArrayBuffer> => {
  const cab = [tipo, ...largo(cuerpo.length + (carga?.length ?? 0)), ...cuerpo];
  const r = new Uint8Array(cab.length + (carga?.length ?? 0));
  r.set(cab);
  if (carga) r.set(carga, cab.length);
  return r;
};

export type Rele = { readonly publica: (tema: string, carga: Uint8Array) => void; readonly vivos: () => number; readonly cierra: () => void };

/**
 * Se conecta a todos los intermediarios a la vez y publica por todos los que respondan:
 * si uno se cae a mitad de partida, el juego ni lo nota.
 */
export const creaRele = (urls: readonly string[], tema: string, recibe: (carga: Uint8Array) => void): Rele => {
  const abiertos: (WebSocket | null)[] = urls.map(() => null);
  let cerrado = false;
  const conecta = (url: string, i: number, espera: number): void => {
    if (cerrado) return;
    let ws: WebSocket;
    try { ws = new WebSocket(url, 'mqtt'); } catch { return void setTimeout(() => conecta(url, i, Math.min(30_000, espera * 2)), espera); }
    ws.binaryType = 'arraybuffer';
    let resto = new Uint8Array(0);
    let latido = 0;
    let ultimo = Date.now();
    let bien = false;
    const limite = setTimeout(() => { if (!bien) ws.close(); }, 8000);
    ws.onopen = () => ws.send(paquete(0x10, [...cadena('MQTT'), 4, 2, 0, 30, ...cadena(`pulsa${Math.random().toString(36).slice(2, 14)}`)]));
    ws.onmessage = (e: MessageEvent) => {
      ultimo = Date.now();
      const nuevo = new Uint8Array(e.data as ArrayBuffer);
      const b = new Uint8Array(resto.length + nuevo.length);
      b.set(resto);
      b.set(nuevo, resto.length);
      let p = 0;
      while (p + 2 <= b.length) {
        let n = 0; let m = 1; let q = p + 1; let mas = true;
        while (mas && q < b.length && q < p + 5) { const x = b[q] ?? 0; n += (x & 127) * m; m *= 128; mas = x > 127; q += 1; }
        if (mas || q + n > b.length) break;
        const tipo = (b[p] ?? 0) >> 4;
        if (tipo === 2) {
          if (b[q + 1] !== 0) { ws.close(); return; }
          ws.send(paquete(0x82, [0, 1, ...cadena(tema), 0]));
        } else if (tipo === 9) {
          if (cerrado) { ws.close(); return; }
          bien = true;
          abiertos[i] = ws;
          latido = window.setInterval(() => { if (Date.now() - ultimo > 45_000) ws.close(); else ws.send(new Uint8Array([0xc0, 0])); }, 15_000);
        } else if (tipo === 3) {
          const t = ((b[q] ?? 0) << 8) | (b[q + 1] ?? 0);
          if (dec.decode(b.subarray(q + 2, q + 2 + t)) === tema) recibe(b.slice(q + 2 + t, q + n));
        }
        p = q + n;
      }
      resto = b.slice(p);
    };
    ws.onclose = () => {
      clearTimeout(limite);
      clearInterval(latido);
      if (abiertos[i] === ws) abiertos[i] = null;
      setTimeout(() => conecta(url, i, bien ? 1000 : Math.min(30_000, espera * 2)), bien ? 1000 : espera);
    };
  };
  urls.forEach((u, i) => conecta(u, i, 1500));
  return {
    cierra: () => { cerrado = true; abiertos.forEach((w) => { if (w) w.close(); }); },
    vivos: () => abiertos.filter((w) => w !== null).length,
    publica: (t, carga) => { const p = paquete(0x30, cadena(t), carga); abiertos.forEach((w) => { if (w && w.readyState === 1 && w.bufferedAmount < 1_000_000) w.send(p); }); },
  };
};
