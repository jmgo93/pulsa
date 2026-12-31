import type { Pregunta } from './tipos.ts';
import { esLejana, leePregunta, llano } from './validar.ts';

/** Filas de un CSV con coma, punto y coma o tabulador, y comillas como las escriben Excel y Hojas de cálculo. */
export const filas = (crudo: string): readonly (readonly string[])[] => {
  const t = crudo.replace(/^\uFEFF/, '');
  const cabecera = t.split(/\r?\n/, 1)[0] ?? '';
  const sep = [';', '\t', ','].reduce((m, s) => (cabecera.split(s).length > cabecera.split(m).length ? s : m), ';');
  const salida: string[][] = [];
  let fila: string[] = [];
  let celda = '';
  let dentro = false;
  for (let i = 0; i < t.length; i++) {
    const c = t.charAt(i);
    if (dentro) {
      if (c === '"' && t.charAt(i + 1) === '"') { celda += '"'; i++; }
      else if (c === '"') dentro = false;
      else celda += c;
    } else if (c === '"' && celda === '') dentro = true;
    else if (c === sep) { fila.push(celda); celda = ''; }
    else if (c === '\n') { fila.push(celda); salida.push(fila); fila = []; celda = ''; }
    else if (c !== '\r') celda += c;
  }
  if (celda !== '' || fila.length > 0) salida.push([...fila, celda]);
  return salida.map((f) => f.map((x) => x.trim())).filter((f) => f.some((x) => x !== ''));
};

export const COLUMNAS = ['pregunta', 'correcta', 'falsa1', 'falsa2', 'falsa3', 'numero', 'unidad', 'tema', 'dificultad', 'edad', 'explicacion', 'anio', 'imagen', 'credito'] as const;
type Columna = (typeof COLUMNAS)[number];

/** Cada fila mala se cuenta aparte, con el número que se ve en la hoja de cálculo. */
export const leeCsv = (crudo: string, nombre: string): { readonly buenas: readonly Pregunta[]; readonly errores: readonly string[] } => {
  const [cabecera, ...resto] = filas(crudo);
  /* «año» y «anio» valen igual. */
  const donde = (c: Columna): number => (cabecera ?? []).findIndex((x) => { const t = llano(x).replace(/[^a-z0-9]/g, ''); return t === c || (c === 'anio' && t === 'ano'); });
  const sitio = Object.fromEntries(COLUMNAS.map((c) => [c, donde(c)])) as Record<Columna, number>;
  if (sitio.pregunta < 0 || (sitio.correcta < 0 && sitio.numero < 0)) return { buenas: [], errores: ['La primera fila tiene que llevar los títulos de las columnas, como en la plantilla.'] };
  const buenas: Pregunta[] = [];
  const errores: string[] = [];
  resto.forEach((f, i) => {
    const v = (c: Columna): string => (sitio[c] < 0 ? '' : (f[sitio[c]] ?? ''));
    const numero = v('numero').replace(/[.\s]/g, '');
    const q = leePregunta(
      {
        texto: v('pregunta'), tema: v('tema'), explicacion: v('explicacion'), dificultad: Number(v('dificultad')) || 2, edadMinima: Number(v('edad')) || 0, anio: v('anio'), imagen: v('imagen'), credito: v('credito'),
        ...(numero ? { numero: Number(numero), unidad: v('unidad') } : { opciones: [v('correcta'), v('falsa1'), v('falsa2'), v('falsa3')] }),
      },
      { nombre, propia: true },
    );
    if (typeof q === 'string') errores.push(`Fila ${i + 2}: ${q}`);
    else buenas.push(q);
  });
  return { buenas, errores };
};

const celda = (x: string): string => (/[;"\n\r]/.test(x) ? `"${x.replace(/"/g, '""')}"` : x);
export const escribeCsv = (ps: readonly Pregunta[]): string =>
  `\uFEFF${[COLUMNAS.join(';'), ...ps.map((p) => [p.texto, ...(p.numero ? ['', '', '', '', String(p.numero.valor), p.numero.unidad] : [...p.opciones, '', '']), p.tema, String(p.dificultad), String(p.edadMinima), p.explicacion, p.epoca ? (p.epoca[0] === p.epoca[1] ? String(p.epoca[0]) : p.epoca.join('-')) : '', esLejana(p.imagen) ? (p.imagen ?? '') : '', p.credito].map(celda).join(';'))].join('\r\n')}\r\n`;
export const PLANTILLA = `\uFEFF${COLUMNAS.join(';')}\r\n¿Cómo se llama nuestro perro?;Trufa;Lolo;Kira;Toby;;;Familia;1;0;Llegó a casa en 2019.;2019;;\r\n¿En qué año se casaron los abuelos?;;;;;1968;año;Familia;3;0;Fue en septiembre.;1968;;\r\n`;
