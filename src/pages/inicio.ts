import { creaInstalador, escuchaInstalacion } from '../web/instala.ts';
import { registraApp } from './app.ts';
import { CODIGO, reciente } from './reciente.ts';

escuchaInstalacion();
const de = <E extends HTMLElement>(id: string): E => document.getElementById(id) as E;
const c = de<HTMLInputElement>('codigo');
de('entrar').addEventListener('submit', (ev) => {
  ev.preventDefault();
  const x = c.value.replace(/\s/g, '').toUpperCase();
  if (CODIGO.test(x)) location.href = `movil.html#${x}`;
  else de('error').textContent = 'El código son las 6 letras que salen en la tele.';
});

/* En un móvil casi siempre se viene a jugar; en una pantalla grande, a ser la tele. */
const esMovil = 'ontouchstart' in window && window.matchMedia('(max-width: 900px)').matches;
if (esMovil) document.body.className = 'movil';
else de('tele').focus();
const sala = reciente();
if (sala) { const v = de<HTMLAnchorElement>('volver'); v.href = `movil.html#${sala}`; v.textContent = `Volver a la sala ${sala}`; v.hidden = false; }

const instalar = de('instalar');
const instalador = creaInstalador({ codigo: null, sal: null, cambia: () => pinta() });
const pinta = (): void => {
  const hueco = de('invita');
  while (hueco.firstChild) hueco.removeChild(hueco.firstChild);
  const t = esMovil ? instalador.tarjeta() : null;
  if (t) hueco.appendChild(t);
  instalar.hidden = instalador.instalada() || t !== null;
};
instalar.addEventListener('click', instalador.abre);
pinta();
registraApp();
