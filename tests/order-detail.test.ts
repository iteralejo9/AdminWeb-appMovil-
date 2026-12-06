import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detailErrorKind, detailPath, formatCm, formatSize, loadDetail } from '../src/order-detail.ts';

test('403 deniega reportes y 404 ambiguo no identifica empresa ni pedido', () => {
  assert.equal(detailErrorKind(403), 'denied');
  assert.equal(detailErrorKind(404), 'missing');
  assert.equal(detailErrorKind(503), 'company-unavailable');
});

test('detalle usa la empresa y pedido seleccionados y codifica la ruta', () => {
  assert.equal(detailPath('empresa A', 'pedido/1'), '/companies/empresa%20A/reports/orders/pedido%2F1');
  assert.equal(formatCm(1597), '159,7 cm');
  assert.equal(formatSize(1200, 805), '120 × 80,5 cm');
});

test('descarta respuestas y errores tardíos tras cambiar de empresa o cerrar', async () => {
  let resolve!: (value: string) => void;
  let reject!: (error: Error) => void;
  const events: string[] = [];
  const stopA = loadDetail(() => new Promise<string>(r => { resolve = r; }), 'A', 'pedido', v => events.push(v), () => events.push('error A'));
  stopA();
  const stopB = loadDetail(() => new Promise<string>((_, r) => { reject = r; }), 'B', 'pedido', v => events.push(v), () => events.push('error B'));
  stopB();
  resolve('datos A'); reject(new Error('tarde'));
  await Promise.resolve();
  assert.deepEqual(events, []);
});

test('entrega únicamente el resultado vigente', async () => {
  const events: string[] = [];
  loadDetail(async path => path, 'B', 'pedido', v => events.push(v), () => events.push('error'));
  await Promise.resolve();
  assert.deepEqual(events, ['/companies/B/reports/orders/pedido']);
});
