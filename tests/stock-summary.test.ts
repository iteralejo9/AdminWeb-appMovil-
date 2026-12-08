import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { readFileSync } from 'node:fs';

test('resumen presenta la tarjeta y el vínculo abre filtro BAJO', () => {
  const reports=readFileSync('src/reports.tsx','utf8');
  const stock=readFileSync('src/stock-view.tsx','utf8');
  const summary=reports.slice(reports.indexOf('function SummaryView'),reports.indexOf('function SalesView'));
  assert.match(summary,/to="\/existencias\?status=BAJO"/);
  assert.match(summary,/d\.stock\.lowStock/); assert.match(summary,/d\.stock\.needsReview/);
  assert.match(stock,/params\.get\('status'\) === 'BAJO'/);
  assert.match(stock,/filter==='BAJO'\?'stock\/low':'stock'/);
});
