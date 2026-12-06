import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { Session } from '../src/session.ts';

// Node's fetch accepts any `this`; browsers throw "Illegal invocation" unless `this` is the global
// object or undefined. This fetcher behaves like the browser one.
function browserLikeFetch(this: unknown, _input: string | URL | Request, _init?: RequestInit): Promise<Response> {
  if (this !== undefined && this !== globalThis) throw new TypeError("Failed to execute 'fetch' on 'Window': Illegal invocation");
  return Promise.resolve(new Response(JSON.stringify({ accessToken: 'a', refreshToken: 'r' }), { status: 200, headers: { 'Content-Type': 'application/json' } }));
}

test('la sesión llama a fetch sin vincularlo a sí misma (como exige el navegador)', async () => {
  let stored = '';
  const s = new Session('https://test', { get: async () => stored, set: async v => { stored = v; }, clear: async () => { stored = ''; } }, browserLikeFetch as typeof fetch);
  await s.login('e@example.invalid', 'x');
  assert.equal(stored, 'r');
});
