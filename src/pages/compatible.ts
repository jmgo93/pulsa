/** Lo que falta en los navegadores de tele de 2018 (Chromium 66). */
type Lista = { flatMap?: unknown };
if (!(Array.prototype as Lista).flatMap)
  Object.defineProperty(Array.prototype, 'flatMap', { value(this: unknown[], f: (x: unknown, i: number, a: unknown[]) => unknown) { return ([] as unknown[]).concat(...this.map(f)); }, writable: true, configurable: true });
if (!Object.fromEntries)
  Object.fromEntries = (xs: Iterable<readonly unknown[]>): Record<string, unknown> => { const r: Record<string, unknown> = {}; Array.from(xs).forEach((x) => { r[String(x[0])] = x[1]; }); return r; };
if (typeof globalThis === 'undefined') (window as unknown as { globalThis: unknown }).globalThis = window;
