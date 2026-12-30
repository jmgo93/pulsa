/** El intermediario es público: todo viaja cifrado con una clave que sale del código de la sala. */
export type Cifra = { readonly sala: string; readonly cierra: (x: unknown) => Promise<Uint8Array>; readonly abre: (b: Uint8Array) => Promise<unknown> };

export const creaCifra = async (codigo: string): Promise<Cifra> => {
  const base = await crypto.subtle.importKey('raw', new TextEncoder().encode(codigo), 'PBKDF2', false, ['deriveBits']);
  const bits = new Uint8Array(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode('pulsa/sala/v1'), iterations: 120_000 }, base, 384));
  const clave = await crypto.subtle.importKey('raw', bits.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return {
    sala: Array.from(bits.slice(32), (b) => `0${b.toString(16)}`.slice(-2)).join(''),
    cierra: async (x) => {
      const iv = crypto.getRandomValues(new Uint8Array(12));
      const c = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, clave, new TextEncoder().encode(JSON.stringify(x))));
      const r = new Uint8Array(12 + c.length);
      r.set(iv);
      r.set(c, 12);
      return r;
    },
    abre: async (b) => JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: b.slice(0, 12) }, clave, b.slice(12)))) as unknown,
  };
};
