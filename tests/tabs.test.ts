import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { claimTab, TAB_KEY, type TabChannel } from '../src/tabs.ts';

/** In-memory BroadcastChannel: messages go to every other channel of the same bus, asynchronously. */
function bus() {
  const channels: TabChannel[] = [];
  return () => {
    const ch: TabChannel = { onmessage: null, postMessage(message) { for (const other of channels) if (other !== ch) setImmediate(() => other.onmessage?.({ data: message })); } };
    channels.push(ch);
    return ch;
  };
}
function store(initial: Record<string, string> = {}) {
  const data = new Map(Object.entries(initial));
  return { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, v: string) => { data.set(k, v); }, removeItem: (k: string) => { data.delete(k); }, data };
}
const KEYS = ['vidrialum_web_refresh', 'vidrialum_company'];
let n = 0; const id = () => 'tab' + (++n);

test('pestaña nueva recibe un id y no es duplicada', async () => {
  const s = store();
  assert.deepEqual(await claimTab(s, bus()(), KEYS, id, 20), { duplicate: false });
  assert.ok(s.data.get(TAB_KEY));
});

test('recargar conserva la sesión: nadie más responde por su id', async () => {
  const s = store({ [TAB_KEY]: 'propia', vidrialum_web_refresh: 'r1' });
  assert.deepEqual(await claimTab(s, bus()(), KEYS, id, 20), { duplicate: false });
  assert.equal(s.data.get(TAB_KEY), 'propia');
  assert.equal(s.data.get('vidrialum_web_refresh'), 'r1');
});

test('pestaña duplicada descarta la sesión copiada y la original la conserva', async () => {
  const open = bus();
  const original = store();
  await claimTab(original, open(), KEYS, id, 20);
  original.setItem('vidrialum_web_refresh', 'r1'); original.setItem('vidrialum_company', 'empresa-a');
  const copy = store(Object.fromEntries(original.data)); // what "Duplicate tab" does
  assert.deepEqual(await claimTab(copy, open(), KEYS, id, 50), { duplicate: true });
  assert.equal(copy.data.get('vidrialum_web_refresh'), undefined);
  assert.equal(copy.data.get('vidrialum_company'), undefined);
  assert.notEqual(copy.data.get(TAB_KEY), original.data.get(TAB_KEY));
  assert.equal(original.data.get('vidrialum_web_refresh'), 'r1');
});

test('una tercera copia de la duplicada también se detecta', async () => {
  const open = bus();
  const a = store(); await claimTab(a, open(), KEYS, id, 20);
  const b = store(Object.fromEntries(a.data)); await claimTab(b, open(), KEYS, id, 50);
  b.setItem('vidrialum_web_refresh', 'rb');
  const c = store(Object.fromEntries(b.data));
  assert.deepEqual(await claimTab(c, open(), KEYS, id, 50), { duplicate: true });
  assert.equal(b.data.get('vidrialum_web_refresh'), 'rb');
});

test('sin BroadcastChannel no bloquea ni borra la sesión', async () => {
  const s = store({ [TAB_KEY]: 'propia', vidrialum_web_refresh: 'r1' });
  assert.deepEqual(await claimTab(s, null, KEYS, id, 20), { duplicate: false });
  assert.equal(s.data.get('vidrialum_web_refresh'), 'r1');
});
