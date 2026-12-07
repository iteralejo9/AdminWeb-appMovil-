import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';
import { normalizeEmail, validEmail, normalizeDecimal, validPrice, validProductName } from '../src/validation.ts';

test('correo normalizado, sin espacios internos', () => {
  assert.equal(normalizeEmail('  USUARIO@ejemplo.ec  '), 'usuario@ejemplo.ec');
  assert.equal(validEmail('  USUARIO@ejemplo.ec  '), true);
  assert.equal(validEmail('usuario @ejemplo.ec'), false);
  assert.equal(validEmail('usuario@ejemplo'), false);
});
test('precios positivos aceptan coma o punto', () => {
  assert.equal(normalizeDecimal(' 12,50 '), '12.50');
  for (const value of ['0,0001', '12,50', '12.50']) assert.equal(validPrice(value), true);
  for (const value of ['0', '0,0000', '-1', '1,2,3', '1e2', '1.12345', '']) assert.equal(validPrice(value), false);
  assert.equal(validPrice('', true), true);
});
test('nombre de producto no admite solo espacios', () => {
  assert.equal(validProductName('   '), false);
  assert.equal(validProductName(' Vidrio '), true);
  assert.equal(validProductName('  Ángulo #2 / negro  '), true);
  assert.equal(validProductName('A'), true);
});
test('mensajes de producto conservan las tildes', () => {
  const source = readFileSync(new URL('../src/main.tsx', import.meta.url), 'utf8');
  assert.ok(source.includes('Revisa el código.'));
  assert.ok(source.includes('Escribe un nombre válido.'));
  assert.ok(!source.includes('c?digo') && !source.includes('v?lido'));
});
