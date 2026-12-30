const f = document.getElementById('entrar') as HTMLFormElement;
const c = document.getElementById('codigo') as HTMLInputElement;
const e = document.getElementById('error') as HTMLElement;
f.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const x = c.value.replace(/\s/g, '').toUpperCase();
  if (/^[A-Z]{6}$/.test(x)) location.href = `movil.html#${x}`;
  else e.textContent = 'El código son las 6 letras que salen en la tele.';
});
if (!('ontouchstart' in window)) (document.getElementById('tele') as HTMLElement).focus();
