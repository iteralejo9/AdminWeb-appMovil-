import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

test('formulario de existencias usa diálogo modal con título, cancelar y confirmación', () => {
  const source=readFileSync('src/stock-view.tsx','utf8');
  assert.match(source,/showModal\(\)/);
  assert.match(source,/aria-labelledby="stock-dialog-title"/);
  assert.match(source,/onCancel=/);
  assert.match(source,/>Cancelar<\/button><\/form><\/dialog>/);
  assert.match(source,/window\.confirm\(/);
  assert.match(source,/No se enviarán cambios/);
  assert.doesNotMatch(source,/enviar\?n/);
});
