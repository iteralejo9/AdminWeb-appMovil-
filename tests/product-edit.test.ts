import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { productForm, productPatch } from '../src/product-edit.ts';
import type { Product } from '../src/api.ts';

const product: Product = { id: 'a', code: 'A', name: 'Vidrio', category: 'GLASS', unit: 'SQUARE_METER', status: 'ACTIVE', salePrice: '12.0000', currency: 'USD', costPrice: '4.0000', thicknessMm: '4.125', widthMm: 2134, heightMm: 3300, lengthMm: null, color: 'Claro', finish: null, profileType: null, aluminumChargeMode: null };
test('no envía cambios aparentes ni campos protegidos', () => {
  const form = productForm(product); form.salePrice = '12'; form.width = '213,4';
  assert.deepEqual(productPatch(product, form, true), {});
});
test('convierte centímetros exactamente y permite borrar opcionales', () => {
  const form = productForm(product); form.thickness = '4,126'; form.width = '120,1'; form.color = ''; form.costPrice = '';
  assert.deepEqual(productPatch(product, form, true), { costPrice: null, color: null, thicknessMm: '4.126', widthMm: 1201 });
});
test('no envía costo sin permiso ni cuando falta en la respuesta', () => {
  const form = productForm(product); form.costPrice = '8';
  assert.deepEqual(productPatch(product, form, false), {});
  const { costPrice: _, ...without } = product;
  assert.deepEqual(productPatch(without, form, true), {});
});
test('rechaza medidas no representables y configuraciones incompatibles', () => {
  const form = productForm(product); form.width = '1.23';
  assert.throws(() => productPatch(product, form, true));
  const aluminum: Product = { ...product, category: 'ALUMINUM', unit: 'UNIT', lengthMm: 6000, aluminumChargeMode: 'BARRA_COMPLETA' };
  const edit = productForm(aluminum); edit.length = ''; assert.throws(() => productPatch(aluminum, edit, true));
  edit.length = '600'; edit.aluminumChargeMode = 'POR_METRO'; assert.throws(() => productPatch(aluminum, edit, true));
});
test('actualiza estado y modo de aluminio permitido', () => {
  const aluminum: Product = { ...product, category: 'ALUMINUM', unit: 'METER', lengthMm: 6000, aluminumChargeMode: 'POR_METRO' };
  const edit = productForm(aluminum); edit.status = 'INACTIVE'; edit.aluminumChargeMode = 'BARRA_COMPLETA';
  assert.deepEqual(productPatch(aluminum, edit, true), { status: 'INACTIVE', aluminumChargeMode: 'BARRA_COMPLETA' });
});
test('montos nuevos positivos y ceros históricos sin modificación', () => {
  const old: Product = { ...product, salePrice: '0.0000', costPrice: '0.0000' };
  const form = productForm(old); form.name = 'Vidrio nuevo'; form.salePrice = '0,0';
  assert.deepEqual(productPatch(old, form, true), { name: 'Vidrio nuevo' });
  form.salePrice = '0,01'; form.costPrice = '0.0001';
  assert.deepEqual(productPatch(old, form, true), { name: 'Vidrio nuevo', salePrice: '0.01', costPrice: '0.0001' });
  const changed = productForm(product); changed.salePrice = '0';
  assert.throws(() => productPatch(product, changed, true), /mayor que cero/);
  changed.salePrice = product.salePrice; changed.costPrice = '0,00';
  assert.throws(() => productPatch(product, changed, true), /mayor que cero/);
});
test('espesor respeta máximo de siete dígitos enteros en milímetros', () => {
  const form = productForm(product);
  form.thickness = '9999999,999';
  assert.deepEqual(productPatch(product, form, true), { thicknessMm: '9999999.999' });
  form.thickness = '10000000';
  assert.throws(() => productPatch(product, form, true), /espesor/);
});
test('espesor en mm conserva valores y acepta coma o punto sin modificar otras dimensiones', () => {
  for (const value of ['4', '6', '6.38', '6.381']) {
    const p = { ...product, thicknessMm: value };
    const form = productForm(p);
    assert.equal(form.thickness, value);
    assert.deepEqual(productPatch(p, form, true), {});
    form.thickness = value.replace('.', ',');
    assert.deepEqual(productPatch(p, form, true), {});
  }
  const form = productForm(product);
  form.thickness = '6,38'; form.width = '100,1'; form.height = '200.2'; form.length = '300';
  assert.deepEqual(productPatch(product, form, true), { thicknessMm: '6.38', widthMm: 1001, heightMm: 2002, lengthMm: 3000 });
  form.thickness = '6.3801';
  assert.throws(() => productPatch(product, form, true), /espesor.*milímetros/);
  form.thickness = '';
  assert.equal(productPatch(product, form, true).thicknessMm, null);
});
