import { networkInterfaces } from 'node:os';

const VIRTUAL = /vethernet|virtualbox|vmware|vbox|docker|wsl|hyper-v|hamachi|tailscale|zerotier|tun|tap|utun|br-|bridge|loopback/i;
const nota = (nombre: string, ip: string): number =>
  (VIRTUAL.test(nombre) ? -100 : 0) + (ip.startsWith('192.168.') ? 30 : ip.startsWith('10.') ? 20 : /^172\.(1[6-9]|2\d|3[01])\./.test(ip) ? 10 : ip.startsWith('169.254.') ? -50 : 0) + (/wi-?fi|wlan|^en0|^wl|inal/i.test(nombre) ? 5 : 0);

/** Direcciones de la red local, la más probable primero. Nunca `localhost`. */
export const direcciones = (): readonly string[] =>
  Object.entries(networkInterfaces())
    .flatMap(([nombre, is]) => (is ?? []).filter((i) => i.family === 'IPv4' && !i.internal).map((i) => ({ ip: i.address, n: nota(nombre, i.address) })))
    .sort((a, b) => b.n - a.n)
    .map((x) => x.ip);
