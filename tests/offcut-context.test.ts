import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { OffcutContext, captureOffcutAction, confirmOffcutAction } from '../src/offcut-context.ts';

function setup() {
  const scope = new OffcutContext();
  let identity: number | null = 1;
  let permitted = true;
  const session = { sessionSnapshot: () => identity, isSessionSnapshotCurrent: (value: number | null) => value !== null && value === identity };
  return { scope, capture: () => captureOffcutAction(scope, session, () => permitted), changeSession: () => { identity = 2; }, revoke: () => { permitted = false; } };
}
test('confirmación A → B o A → B → A no envía descarte de A', () => {
  for (const changes of [1, 2]) {
    const s = setup(); let sent = 0; const current = s.capture();
    const pending = confirmOffcutAction(current, () => { for (let i = 0; i < changes; i++) s.scope.invalidate(); return true; }, () => { sent++; return Promise.resolve(); });
    assert.equal(pending, null); assert.equal(sent, 0);
  }
});
test('cambio de sesión o permiso durante confirmación no transmite', () => {
  for (const change of ['session', 'permission']) {
    const s = setup(); let sent = 0; const current = s.capture();
    assert.equal(confirmOffcutAction(current, () => { if (change === 'session') s.changeSession(); else s.revoke(); return true; }, () => { sent++; return Promise.resolve(); }), null);
    assert.equal(sent, 0);
  }
});
test('respuesta o error tardío de A no se entrega después de cambiar a B', async () => {
  for (const fail of [false, true]) {
    const s = setup(); const current = s.capture(); let resolve!: () => void; let reject!: (e: Error) => void; let applied = 0;
    const pending = confirmOffcutAction(current, () => true, () => new Promise<void>((ok, no) => { resolve = ok; reject = no; }))!;
    const result = pending.then(() => { if (current()) applied++; }, () => { if (current()) applied++; });
    s.scope.invalidate(); if (fail) reject(new Error('error de A')); else resolve(); await result;
    assert.equal(applied, 0);
  }
});
test('confirmación vigente envía una vez y permite procesar respuesta', async () => {
  const s = setup(); const current = s.capture(); let sent = 0;
  const pending = confirmOffcutAction(current, () => true, async () => { sent++; return 'ok'; });
  assert.equal(await pending, 'ok'); assert.equal(sent, 1); assert.equal(current(), true);
});
