import { spawn } from 'node:child_process';
import type { ChildProcess } from 'node:child_process';

/** Orden nativa de cada sistema que impide la suspensión mientras viva este programa. */
const orden = (): readonly [string, readonly string[]] | null => {
  const pid = String(process.pid);
  if (process.platform === 'darwin') return ['caffeinate', ['-dims', '-w', pid]];
  if (process.platform === 'linux') return ['systemd-inhibit', ['--what=idle:sleep', '--who=Pulsa', '--why=Partida en curso', 'tail', `--pid=${pid}`, '-f', '/dev/null']];
  if (process.platform !== 'win32') return null;
  /* ES_CONTINUOUS | ES_SYSTEM_REQUIRED | ES_DISPLAY_REQUIRED = 0x80000003 */
  const ps = [
    `Add-Type -Name P -Namespace W -MemberDefinition '[DllImport("kernel32.dll")] public static extern uint SetThreadExecutionState(uint f);'`,
    `while (Get-Process -Id ${pid} -ErrorAction SilentlyContinue) { [void][W.P]::SetThreadExecutionState([uint32]2147483651); Start-Sleep -Seconds 20 }`,
  ].join('; ');
  return ['powershell.exe', ['-NoProfile', '-NonInteractive', '-WindowStyle', 'Hidden', '-Command', ps]];
};

/** `avisa(false)` si el sistema no lo permite: el juego sigue, pero hay que decirlo. */
export const mantenDespierto = (avisa: (activo: boolean) => void): (() => void) => {
  const o = orden();
  if (!o) {
    avisa(false);
    return () => undefined;
  }
  let hijo: ChildProcess | null = spawn(o[0], [...o[1]], { stdio: 'ignore', windowsHide: true });
  const inicio = setTimeout(() => avisa(hijo !== null), 1500);
  const cae = (): void => {
    if (!hijo) return;
    hijo = null;
    clearTimeout(inicio);
    avisa(false);
  };
  hijo.once('error', cae);
  hijo.once('exit', cae);
  return () => {
    const h = hijo;
    hijo = null;
    clearTimeout(inicio);
    h?.kill();
  };
};
