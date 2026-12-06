import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { buildReportQuery, formatDate, type Filters } from '../src/report-params.ts';

const none: Filters = { date: '', from: '', to: '', customer: '', operational: '', payment: '' };
const ok = (r: ReturnType<typeof buildReportQuery>) => { assert.ok('query' in r, 'error' in r ? r.error : ''); return new URLSearchParams(r.query); };
const err = (r: ReturnType<typeof buildReportQuery>) => { assert.ok('error' in r); return r.error; };

test('resumen: fecha opcional y válida', () => {
  assert.equal(ok(buildReportQuery('summary', none)).toString(), '');
  assert.equal(ok(buildReportQuery('summary', { ...none, date: '2026-12-05' })).get('fecha'), '2026-12-05');
  err(buildReportQuery('summary', { ...none, date: '2026-02-30' }));
});

test('ventas exige rango y admite hasta 366 días inclusive', () => {
  err(buildReportQuery('sales', none));
  const q = ok(buildReportQuery('sales', { ...none, from: '2025-01-01', to: '2026-01-01' })); // 366 días
  assert.equal(q.get('desde'), '2025-01-01'); assert.equal(q.get('hasta'), '2026-01-01');
  assert.match(err(buildReportQuery('sales', { ...none, from: '2025-01-01', to: '2026-01-02' })), /366/);
  err(buildReportQuery('sales', { ...none, from: '2026-12-05', to: '2026-12-04' }));
});

test('pedidos: filtros opcionales y sin parámetros vacíos', () => {
  assert.equal(ok(buildReportQuery('orders', none)).toString(), '');
  const q = ok(buildReportQuery('orders', { ...none, customer: '  Peña ', operational: 'LISTO', payment: 'PARCIAL' }));
  assert.equal(q.get('cliente'), 'Peña'); assert.equal(q.get('estadoOperativo'), 'LISTO'); assert.equal(q.get('estadoPago'), 'PARCIAL');
});

test('cliente: mínimo dos caracteres y sin comodines', () => {
  err(buildReportQuery('orders', { ...none, customer: 'a' }));
  for (const c of ['50%', 'a_b', 'a\b', '<x>']) err(buildReportQuery('orders', { ...none, customer: c }));
  ok(buildReportQuery('orders', { ...none, customer: "José O'Neil (Obra 2)" }));
});

test('las fechas se muestran como dd/mm/aaaa sin cambio de zona', () => {
  assert.equal(formatDate('2026-12-05'), '05/12/2026');
  assert.equal(formatDate('2026-01-01'), '01/01/2026');
  assert.equal(formatDate('otro'), 'otro');
});
