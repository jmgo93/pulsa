/** Qué dirección va en el QR. Uso: npm test */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ordena } from '../src/servidor/red.ts';

test('la red de casa va antes que las de máquinas virtuales, aunque se llamen «Ethernet»', () => {
  const r = ordena([
    { nombre: 'Conexión de área local', ip: '169.254.7.7', mac: '00:ff:ad:00:00:01' },
    { nombre: 'Ethernet 3', ip: '192.168.56.1', mac: '0a:00:27:00:00:0c' },
    { nombre: 'VMware Network Adapter VMnet8', ip: '192.168.80.1', mac: '00:50:56:c0:00:08' },
    { nombre: 'Ethernet', ip: '10.0.0.5', mac: 'b8:ae:ed:00:00:01' },
  ]);
  assert.deepEqual(r.claras, ['10.0.0.5']); assert.equal(r.todas[0], '10.0.0.5');
  assert.equal(r.todas.length, 3, 'las demás siguen a mano, salvo la que no tiene red');
});

test('con cable y wifi a la vez se ofrecen las dos', () => {
  const r = ordena([{ nombre: 'Ethernet', ip: '192.168.1.10', mac: 'b8:ae:ed:00:00:01' }, { nombre: 'Wi-Fi', ip: '192.168.1.11', mac: 'b8:ae:ed:00:00:02' }]);
  assert.deepEqual(r.claras, ['192.168.1.11', '192.168.1.10']);
});

test('si solo hay adaptadores raros, no se queda sin ninguna', () => {
  assert.deepEqual(ordena([{ nombre: 'vEthernet', ip: '172.20.0.1', mac: '00:15:5d:00:00:01' }]).todas, ['172.20.0.1']);
  assert.deepEqual(ordena([{ nombre: 'Wi-Fi', ip: '169.254.1.1', mac: 'b8:ae:ed:00:00:02' }]).todas, ['169.254.1.1']);
  assert.deepEqual(ordena([]).todas, []);
});
