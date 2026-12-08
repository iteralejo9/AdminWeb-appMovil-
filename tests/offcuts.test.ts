import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { canOffcut, cmToMm, emptyFilters, offcutQuery } from '../src/offcuts.ts';

test('medidas en cm, sin redondear precisión no admitida', () => {
  assert.equal(cmToMm('120,5'), 1205);
  assert.equal(cmToMm('1.25'), null);
  assert.equal(cmToMm('0'), null);
});
test('búsqueda por material con parámetros del servidor', () => {
  const glass = new URLSearchParams(offcutQuery({ ...emptyFilters, material: 'VIDRIO', width: '80', height: '120,5', thickness: '6,38', color: ' Azul ' }));
  assert.equal(glass.get('needWidthMm'), '800'); assert.equal(glass.get('needHeightMm'), '1205'); assert.equal(glass.get('thicknessMm'), '6.38'); assert.equal(glass.get('color'), 'Azul');
  assert.equal(new URLSearchParams(offcutQuery({ ...emptyFilters, material: 'ALUMINIO', length: '150' })).get('needLengthMm'), '1500');
  assert.throws(() => offcutQuery({ ...emptyFilters, material: 'VIDRIO', width: '1' }));
  assert.throws(() => offcutQuery({ ...emptyFilters, material: 'ALUMINIO', length: '1', width: '1' }));
});
test('permisos por empresa y por área', () => {
  const a = { companyId: 'a', permissions: [], areas: [{ systemKey: 'VIDRIO', permissions: ['offcuts.read', 'offcuts.manage'] }] };
  assert.equal(canOffcut(a, 'offcuts.read'), true); assert.equal(canOffcut(a, 'offcuts.manage', 'VIDRIO'), true); assert.equal(canOffcut(a, 'offcuts.manage', 'ALUMINIO'), false);
  assert.equal(canOffcut({ companyId: 'a', permissions: ['offcuts.manage'] }, 'offcuts.manage', 'ALUMINIO'), true);
});
