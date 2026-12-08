import { test } from 'node:test';
import assert from 'node:assert/strict';
import { productExtras } from '../src/product-create.ts';
import { productForm, productPatch } from '../src/product-edit.ts';
import type { Product } from '../src/api.ts';

const base = { category: 'ALUMINUM', unit: 'UNIT', aluminumChargeMode: 'POR_PIEZA', length: '600', width: '', height: '', sheetPrice: '' };
test('creación por pieza admite unidad o metro y exige largo y modo compatible', () => {
  assert.deepEqual(productExtras(base), { aluminumChargeMode: 'POR_PIEZA', lengthMm: 6000 });
  assert.deepEqual(productExtras({ ...base, unit: 'METER', length: '213,4' }), { aluminumChargeMode: 'POR_PIEZA', lengthMm: 2134 });
  assert.throws(() => productExtras({ ...base, unit: 'SQUARE_METER' }));
  assert.throws(() => productExtras({ ...base, length: '214748364,8' }));
  assert.throws(() => productExtras({ ...base, length: '' }));
});
test('plancha se envía sólo para vidrio y conserva precisión', () => {
  const glass = { ...base, category: 'GLASS', width: '330', height: '213,4', sheetPrice: '126,7600' };
  assert.deepEqual(productExtras(glass), { widthMm: 3300, heightMm: 2134, sheetPrice: '126.7600' });
  assert.throws(() => productExtras({ ...glass, sheetPrice: '1.00001' }));
  assert.deepEqual(productExtras({ ...base, sheetPrice: '5', width: '1' }), { aluminumChargeMode: 'POR_PIEZA', lengthMm: 6000 });
});
test('edición respeta precio de plancha, nulos y unidades inmutables', () => {
  const p: Product = { id: '1', code: 'V', name: 'Vidrio', category: 'GLASS', unit: 'SQUARE_METER', salePrice: '12.0000', sheetPrice: '20.0000', currency: 'USD', status: 'ACTIVE', color: null, finish: null, profileType: null, thicknessMm: null, widthMm: 3300, heightMm: 2134, lengthMm: null, aluminumChargeMode: null };
  const f = productForm(p); assert.deepEqual(productPatch(p, f, false), {});
  f.sheetPrice = ''; assert.deepEqual(productPatch(p, f, false), { sheetPrice: null });
  f.sheetPrice = '0'; assert.deepEqual(productPatch(p, f, false), { sheetPrice: '0' });
  const a = { ...p, category: 'ALUMINUM', unit: 'UNIT', lengthMm: 6000, aluminumChargeMode: 'POR_PIEZA' as const };
  assert.deepEqual(productPatch(a, productForm(a), false), {});
  const af = productForm(a); af.aluminumChargeMode = 'POR_METRO'; assert.throws(() => productPatch(a, af, false));
});
