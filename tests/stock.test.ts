import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { canStock, decimalStock, status, historyCurrent } from '../src/stock.ts';

test('permisos por área y empresa', () => {
  const access = { companyId:'a', permissions:['stock.read'], areas:[{systemKey:'VIDRIO', permissions:['stock.manage']}] };
  assert.equal(canStock(access, 'stock.read', 'ALUMINIO'), true);
  assert.equal(canStock(access, 'stock.manage', 'VIDRIO'), true);
  assert.equal(canStock(access, 'stock.manage', 'ALUMINIO'), false);
  assert.equal(canStock({ companyId:'b', permissions:[] }, 'stock.read'), false);
});
test('historial tardío no mezcla producto, generación ni empresa o sesión', () => {
  assert.equal(historyCurrent('a',1,()=>({productId:'a',generation:1,scopeValid:true})),true);
  assert.equal(historyCurrent('a',1,()=>({productId:'b',generation:1,scopeValid:true})),false);
  assert.equal(historyCurrent('a',1,()=>({productId:'a',generation:2,scopeValid:true})),false);
  assert.equal(historyCurrent('a',1,()=>({productId:'a',generation:1,scopeValid:false})),false);
});
test('cantidades y productos sin conteo', () => {
  assert.equal(decimalStock('0,5', true), '0.5');
  assert.equal(decimalStock('0', true), null);
  assert.equal(decimalStock('-1'), null);
  assert.equal(decimalStock('1.00001'), null);
  assert.equal(status({counted:false,status:'AGOTADO'} as Parameters<typeof status>[0]), 'Sin conteo inicial');
});
