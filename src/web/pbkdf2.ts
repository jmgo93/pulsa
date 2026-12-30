/**
 * PBKDF2 con HMAC-SHA-256, a mano. Solo se usa donde el navegador no lo trae: las teles LG de 2016 y 2017 (Chromium 38).
 * Da exactamente lo mismo que `crypto.subtle`, pero a trozos, para que la pantalla no se quede parada mientras tanto.
 */
const constantes = (): { readonly k: Int32Array; readonly inicio: Int32Array } => {
  const k = new Int32Array(64);
  const inicio = new Int32Array(8);
  const parte = (x: number): number => ((x - Math.floor(x)) * 4294967296) | 0;
  let n = 0;
  for (let c = 2; n < 64; c++) {
    let primo = true;
    for (let d = 2; d * d <= c; d++) if (c % d === 0) { primo = false; break; }
    if (!primo) continue;
    if (n < 8) inicio[n] = parte(Math.pow(c, 1 / 2));
    k[n] = parte(Math.pow(c, 1 / 3));
    n += 1;
  }
  return { k, inicio };
};
const { k: K, inicio: INICIO } = constantes();
const W = new Int32Array(64);

/** Una vuelta de SHA-256: mezcla en `e` las 16 palabras de `m`. */
const mezcla = (e: Int32Array, m: Int32Array): void => {
  for (let i = 0; i < 16; i++) W[i] = m[i]!;
  for (let i = 16; i < 64; i++) {
    const x = W[i - 15]!;
    const y = W[i - 2]!;
    W[i] = (W[i - 16]! + W[i - 7]! + (((x >>> 7) | (x << 25)) ^ ((x >>> 18) | (x << 14)) ^ (x >>> 3)) + (((y >>> 17) | (y << 15)) ^ ((y >>> 19) | (y << 13)) ^ (y >>> 10))) | 0;
  }
  let a = e[0]!; let b = e[1]!; let c = e[2]!; let d = e[3]!; let f = e[4]!; let g = e[5]!; let h = e[6]!; let j = e[7]!;
  for (let i = 0; i < 64; i++) {
    const t = (j + (((f >>> 6) | (f << 26)) ^ ((f >>> 11) | (f << 21)) ^ ((f >>> 25) | (f << 7))) + ((f & g) ^ (~f & h)) + K[i]! + W[i]!) | 0;
    const u = ((((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10))) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
    j = h; h = g; g = f; f = (d + t) | 0; d = c; c = b; b = a; a = (t + u) | 0;
  }
  e[0] = (e[0]! + a) | 0; e[1] = (e[1]! + b) | 0; e[2] = (e[2]! + c) | 0; e[3] = (e[3]! + d) | 0;
  e[4] = (e[4]! + f) | 0; e[5] = (e[5]! + g) | 0; e[6] = (e[6]! + h) | 0; e[7] = (e[7]! + j) | 0;
};

/** Un bloque de 64 octetos con el texto, su cierre y su longitud, contando los 64 octetos de clave que van delante. */
const bloque = (b: readonly number[]): Int32Array => {
  const m = new Int32Array(16);
  b.concat(128).forEach((x, i) => { m[i >> 2] = m[i >> 2]! | (x << (24 - (i % 4) * 8)); });
  m[15] = (64 + b.length) * 8;
  return m;
};

/** `clave` de hasta 64 octetos y `sal` de hasta 51: aquí son un código de sala y una frase fija. */
export const pbkdf2 = async (clave: Uint8Array, sal: Uint8Array, vueltas: number, octetos: number, tramoMs = 40): Promise<Uint8Array> => {
  if (clave.length > 64 || sal.length > 51) throw new Error('pbkdf2: clave o sal demasiado largas');
  const relleno = (x: number): Int32Array => {
    const m = new Int32Array(16);
    for (let i = 0; i < 64; i++) m[i >> 2] = m[i >> 2]! | (((clave[i] ?? 0) ^ x) << (24 - (i % 4) * 8));
    const e = new Int32Array(INICIO);
    mezcla(e, m);
    return e;
  };
  const dentro = relleno(0x36);
  const fuera = relleno(0x5c);
  const m = new Int32Array(16);
  m[8] = 0x80000000 | 0;
  m[15] = 96 * 8;
  const e = new Int32Array(8);
  const hmac = (primero: Int32Array): void => {
    e.set(dentro); mezcla(e, primero);
    m.set(e); e.set(fuera); mezcla(e, m);
  };
  const salida = new Uint8Array(octetos);
  for (let n = 1; (n - 1) * 32 < octetos; n++) {
    hmac(bloque(Array.from(sal).concat([0, 0, 0, n])));
    const suma = new Int32Array(e);
    let hechas = 1;
    while (hechas < vueltas) {
      const fin = Date.now() + tramoMs;
      do {
        for (let i = 0; i < 500 && hechas < vueltas; i++, hechas++) {
          m.set(e); hmac(m);
          for (let q = 0; q < 8; q++) suma[q] = suma[q]! ^ e[q]!;
        }
      } while (hechas < vueltas && Date.now() < fin);
      if (hechas < vueltas) await new Promise((r) => setTimeout(r, 0));
    }
    for (let i = 0; i < 32 && (n - 1) * 32 + i < octetos; i++) salida[(n - 1) * 32 + i] = suma[i >> 2]! >>> (24 - (i % 4) * 8);
  }
  return salida;
};
