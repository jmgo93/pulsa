import { networkInterfaces } from 'node:os';

export type Red = { readonly nombre: string; readonly ip: string; readonly mac: string };

const VIRTUAL = /vethernet|virtualbox|vmware|vbox|docker|wsl|hyper-v|hamachi|tailscale|zerotier|tun|tap|utun|br-|bridge|loopback/i;
/** Windows llama «Ethernet 3» a un adaptador de VirtualBox: el nombre no basta, pero el fabricante sí lo delata. VirtualBox, VMware, Hyper-V, Docker y TAP. */
const FABRICANTE = /^(0a:00:27|08:00:27|00:50:56|00:0c:29|00:05:69|00:1c:14|00:15:5d|02:42|00:ff)/i;
const sinRed = (ip: string): boolean => ip.startsWith('169.254.');
const deMentira = (r: Red): boolean => VIRTUAL.test(r.nombre) || FABRICANTE.test(r.mac) || sinRed(r.ip);
const nota = (r: Red): number =>
  (deMentira(r) ? -100 : 0) + (r.ip.startsWith('192.168.') ? 30 : r.ip.startsWith('10.') ? 20 : /^172\.(1[6-9]|2\d|3[01])\./.test(r.ip) ? 10 : sinRed(r.ip) ? -50 : 0) + (/wi-?fi|wlan|^en0|^wl|inal/i.test(r.nombre) ? 5 : 0);

/** La más probable primero. `claras` son las que parecen la red de casa; `todas` incluye el resto, por si el orden se equivoca y hay que cambiar desde la sala. */
export const ordena = (redes: readonly Red[]): { readonly claras: readonly string[]; readonly todas: readonly string[] } => {
  const o = [...redes].sort((a, b) => nota(b) - nota(a));
  const claras = o.filter((r) => !deMentira(r)).map((r) => r.ip);
  const utiles = o.filter((r) => !sinRed(r.ip));
  return { claras, todas: (utiles.length ? utiles : o).map((r) => r.ip) };
};

const redes = (): readonly Red[] => Object.entries(networkInterfaces()).flatMap(([nombre, is]) => (is ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => ({ nombre, ip: i.address, mac: i.mac })));

/** Direcciones de la red local. Nunca `localhost`. */
export const direcciones = (): readonly string[] => ordena(redes()).todas;
/** Las que merece la pena enseñar en la ventana del programa. */
export const direccionesClaras = (): readonly string[] => { const { claras, todas } = ordena(redes()); return claras.length ? claras : todas; };
