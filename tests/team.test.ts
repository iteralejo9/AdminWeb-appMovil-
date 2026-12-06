import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { assignmentLabel, catalog, cleanCode, currentAssignment, invitationBody, invitationLabel, invitationLink, isInternal, planRoleChange, rolePath, type MemberDetail } from '../src/team.ts';

const roles = [
  { id: 'r-m', name: 'Mostrador', systemKey: null }, { id: 'r-b', name: 'Bodega', systemKey: null },
  { id: 'r-o', name: '__propietario_operaciones__', systemKey: null }, { id: 'r-a', name: '__system_admin__', systemKey: 'ADMIN' },
];
const areas = [
  { id: 'a-v', name: 'Vidrio', systemKey: 'VIDRIO', status: 'ACTIVE' }, { id: 'a-al', name: 'Aluminio', systemKey: 'ALUMINIO', status: 'ACTIVE' },
  { id: 'a-m', name: 'Mostrador', systemKey: 'MOSTRADOR', status: 'ACTIVE' },
];
const c = catalog(roles, areas)!;
const ref = (id: string) => roles.find(r => r.id === id)!;
const member = (global: string[], byArea: Record<string, string[]> = {}): MemberDetail => ({
  membershipId: 'm1', status: 'ACTIVE', user: { id: 'u1', name: 'Ana', status: 'ACTIVE' }, globalRoles: global.map(ref),
  areas: Object.entries(byArea).map(([id, rs]) => ({ ...areas.find(a => a.id === id)!, roles: rs.map(ref) })),
});

test('catálogo: sólo roles estándar y áreas activas; null si falta alguno', () => {
  assert.deepEqual(c, { mostrador: 'r-m', bodega: 'r-b', vidrio: 'a-v', aluminio: 'a-al' });
  assert.equal(catalog(roles, areas.map(a => a.systemKey === 'VIDRIO' ? { ...a, status: 'DISABLED' } : a)), null);
  assert.equal(catalog(roles.filter(r => r.name !== 'Bodega'), areas), null);
  assert.ok(isInternal(ref('r-o')) && !isInternal(ref('r-m')));
});

test('rol actual y etiqueta visible', () => {
  assert.equal(currentAssignment(member([]), c), 'NINGUNO');
  assert.equal(currentAssignment(member(['r-m']), c), 'MOSTRADOR');
  assert.equal(currentAssignment(member([], { 'a-v': ['r-b'], 'a-al': [] }), c), 'BODEGA_VIDRIO');
  assert.equal(currentAssignment(member([], { 'a-v': ['r-b'], 'a-al': ['r-b'] }), c), 'BODEGA_AMBAS');
  assert.equal(currentAssignment(member(['r-m'], { 'a-v': ['r-b'] }), c), 'OTRO');
  assert.equal(currentAssignment(member([], { 'a-m': ['r-b'] }), c), 'OTRO');
  assert.equal(assignmentLabel(member(['r-a', 'r-o']), c), 'Administración');
  assert.equal(assignmentLabel(member([], { 'a-al': ['r-b'] }), c), 'Bodega · Aluminio');
  assert.equal(assignmentLabel(member([]), c), 'Sin rol');
  assert.equal(assignmentLabel(member(['r-m']), null), 'Rol personalizado');
});

test('cambiar de rol: sólo los ámbitos que cambian, primero quitar y luego dar', () => {
  assert.deepEqual(planRoleChange(member(['r-m']), c, 'BODEGA_VIDRIO'), [{ areaId: null, roleIds: [] }, { areaId: 'a-v', roleIds: ['r-b'] }]);
  assert.deepEqual(planRoleChange(member([], { 'a-v': ['r-b'] }), c, 'BODEGA_ALUMINIO'), [{ areaId: 'a-v', roleIds: [] }, { areaId: 'a-al', roleIds: ['r-b'] }]);
  assert.deepEqual(planRoleChange(member([], { 'a-v': ['r-b'], 'a-al': ['r-b'] }), c, 'NINGUNO'), [{ areaId: 'a-v', roleIds: [] }, { areaId: 'a-al', roleIds: [] }]);
  assert.deepEqual(planRoleChange(member(['r-m']), c, 'MOSTRADOR'), []);
  // Conserva roles que esta pantalla no gestiona (los PUT reemplazan la lista completa).
  assert.deepEqual(planRoleChange(member(['r-o', 'r-m']), c, 'NINGUNO'), [{ areaId: null, roleIds: ['r-o'] }]);
  assert.equal(rolePath('/companies/c1', 'm1', { areaId: null, roleIds: [] }), '/companies/c1/members/m1/roles');
  assert.equal(rolePath('/companies/c1', 'm1', { areaId: 'a-v', roleIds: [] }), '/companies/c1/areas/a-v/members/m1/roles');
});

test('cuerpo de la invitación según el rol', () => {
  assert.deepEqual(invitationBody(' Ana@Correo.COM ', 'MOSTRADOR', c), { email: 'ana@correo.com', roleIds: ['r-m'], areaRoles: [] });
  assert.deepEqual(invitationBody('a@b.co', 'BODEGA_AMBAS', c).areaRoles, [{ roleId: 'r-b', areaId: 'a-v' }, { roleId: 'r-b', areaId: 'a-al' }]);
  assert.deepEqual(invitationBody('a@b.co', 'BODEGA_ALUMINIO', c), { email: 'a@b.co', roleIds: [], areaRoles: [{ roleId: 'r-b', areaId: 'a-al' }] });
  assert.throws(() => invitationBody('sin-arroba', 'MOSTRADOR', c), /correo válido/);
  assert.throws(() => invitationBody('a@b.co', 'NINGUNO', c), /Elige un rol/);
});

test('etiqueta de invitación, enlace y código pegado', () => {
  const area = (id: string) => ({ id, name: areas.find(a => a.id === id)!.name, systemKey: '' });
  assert.equal(invitationLabel({ roles: [{ id: 'r-m', name: 'Mostrador' }], areaRoles: [] }), 'Mostrador');
  assert.equal(invitationLabel({ roles: [], areaRoles: [{ role: { id: 'r-b', name: 'Bodega' }, area: area('a-v') }, { role: { id: 'r-b', name: 'Bodega' }, area: area('a-al') }] }), 'Bodega · Vidrio y Aluminio');
  const code = 'Ab_-'.repeat(10) + 'xyz';
  assert.equal(invitationLink('http://localhost:5173/', code), `http://localhost:5173/invitacion?codigo=${code}`);
  assert.equal(cleanCode(` ${code.slice(0, 20)}\n${code.slice(20)} `), code);
  assert.equal(cleanCode('corto'), null);
  assert.equal(cleanCode(code + '/'), null);
});
