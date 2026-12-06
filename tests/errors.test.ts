import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { errorMessage, isCompanyGone } from '../src/errors.ts';
import { ApiError, NetworkError, TimeoutError, StorageError, SessionEnded } from '../src/session.ts';

const api = (status: number) => new ApiError(status, 'texto interno del servidor');

test('401 al iniciar sesión es credencial incorrecta; fuera del inicio es sesión terminada', () => {
  assert.equal(errorMessage(api(401), 'login'), 'Correo o contraseña incorrectos.');
  assert.equal(errorMessage(api(401)), 'Tu sesión terminó. Vuelve a entrar.');
  assert.equal(errorMessage(api(401), 'product'), 'Tu sesión terminó. Vuelve a entrar.');
});

test('429 se explica en vez de mensaje genérico', () => {
  assert.equal(errorMessage(api(429), 'login'), 'Demasiados intentos. Espera un momento.');
});

test('403, 404 y 503 tienen mensajes humanos', () => {
  assert.equal(errorMessage(api(403)), 'No tienes acceso a esta sección.');
  assert.equal(errorMessage(api(403), 'product'), 'No tienes permiso para crear productos.');
  assert.equal(errorMessage(api(404)), 'Ya no tienes acceso a esta empresa.');
  assert.equal(errorMessage(api(503)), 'Esta empresa aún no está configurada.');
});

test('errores de producto: duplicado y datos inválidos', () => {
  assert.equal(errorMessage(api(409), 'product'), 'Ya existe un producto con ese código.');
  assert.equal(errorMessage(api(400), 'product'), 'Revisa los datos del producto.');
});

test('errores de red, tiempo y almacenamiento conservan su texto', () => {
  for (const e of [new NetworkError(), new TimeoutError(), new StorageError(), new SessionEnded()]) assert.equal(errorMessage(e), e.message);
  assert.notEqual(errorMessage(new NetworkError()), errorMessage(new Error('x')));
});

test('ningún mensaje expone códigos HTTP ni texto del servidor', () => {
  for (const s of [400, 401, 403, 404, 409, 429, 500, 502, 503]) {
    const m = errorMessage(api(s));
    assert.doesNotMatch(m, /\b\d{3}\b/);
    assert.doesNotMatch(m, /HTTP|status|error|interno/i);
  }
  assert.equal(errorMessage(new Error('stack interno: SELECT ...')), 'No se pudo completar la solicitud. Intenta de nuevo.');
});

test('sólo 404 y 503 significan que la empresa ya no está disponible', () => {
  assert.equal(isCompanyGone(api(404)), true);
  assert.equal(isCompanyGone(api(503)), true);
  for (const s of [400, 401, 403, 409, 500]) assert.equal(isCompanyGone(api(s)), false);
  assert.equal(isCompanyGone(new NetworkError()), false);
});

test('equipo y aceptar código: mensajes propios sin detalles internos', () => {
  assert.equal(errorMessage(api(400), 'team'), 'Revisa los datos de la invitación.');
  assert.equal(errorMessage(api(403), 'team'), 'No tienes permiso para hacer este cambio.');
  assert.equal(errorMessage(api(409), 'team'), 'Esta invitación o persona ya no se puede modificar.');
  assert.equal(errorMessage(api(400), 'accept'), 'El código no es válido, ya se usó o es para otro correo.');
  assert.equal(errorMessage(api(429), 'accept'), 'Demasiados intentos. Espera un momento.');
  assert.equal(errorMessage(api(401), 'team'), 'Tu sesión terminó. Vuelve a entrar.');
});
