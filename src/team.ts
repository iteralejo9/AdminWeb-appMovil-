// Equipo: lógica pura (sin React ni red) para docs/CONTRATO_EQUIPO.md de la carpeta de coordinación.

export type Role = { id: string; name: string; systemKey: string | null; permissions?: string[] };
export type Area = { id: string; name: string; systemKey: string; status: string };
export type RoleRef = { id: string; name: string; systemKey: string | null };
export type MemberDetail = {
  membershipId: string; status: string; user: { id: string; name: string; status: string };
  globalRoles: RoleRef[]; areas: { id: string; name: string; systemKey: string; status: string; roles: RoleRef[] }[];
};
export type Invitation = {
  id: string; email: string; status: 'PENDIENTE' | 'ACEPTADA' | 'REVOCADA' | 'VENCIDA';
  roles: { id: string; name: string }[]; areaRoles: { role: { id: string; name: string }; area: { id: string; name: string; systemKey: string } }[];
  createdAt: string; expiresAt: string;
};

/** Lo que el panel deja elegir. Bodega trabaja por área; Mostrador, en toda la empresa. */
export type Assignment = 'NINGUNO' | 'MOSTRADOR' | 'BODEGA_VIDRIO' | 'BODEGA_ALUMINIO' | 'BODEGA_AMBAS';
export const ASSIGNMENTS: { value: Assignment; label: string }[] = [
  { value: 'MOSTRADOR', label: 'Mostrador' },
  { value: 'BODEGA_VIDRIO', label: 'Bodega · Vidrio' },
  { value: 'BODEGA_ALUMINIO', label: 'Bodega · Aluminio' },
  { value: 'BODEGA_AMBAS', label: 'Bodega · Vidrio y Aluminio' },
];
export const ROLE_HINTS: Record<'Mostrador' | 'Bodega', string> = {
  Mostrador: 'Ventas, entregas y cobros.',
  Bodega: 'Ve y avanza las comandas de su área.',
};

/** Los roles cuyo nombre empieza por "__" son internos y no se muestran. */
export const isInternal = (role: { name: string }) => role.name.startsWith('__');

export type Catalog = { mostrador: string; bodega: string; vidrio: string; aluminio: string };
/** Ids de los roles y áreas estándar; null si la empresa no los tiene (no se puede gestionar desde aquí). */
export function catalog(roles: Role[], areas: Area[]): Catalog | null {
  const mostrador = roles.find(r => r.name === 'Mostrador' && !r.systemKey)?.id;
  const bodega = roles.find(r => r.name === 'Bodega' && !r.systemKey)?.id;
  const vidrio = areas.find(a => a.systemKey === 'VIDRIO' && a.status === 'ACTIVE')?.id;
  const aluminio = areas.find(a => a.systemKey === 'ALUMINIO' && a.status === 'ACTIVE')?.id;
  return mostrador && bodega && vidrio && aluminio ? { mostrador, bodega, vidrio, aluminio } : null;
}

const has = (roles: RoleRef[], id: string) => roles.some(r => r.id === id);
const areaRoles = (m: MemberDetail, areaId: string) => m.areas.find(a => a.id === areaId)?.roles ?? [];

/** Quien tiene el rol de administración (dueño o administrador) no se gestiona desde esta pantalla. */
export const isAdmin = (m: MemberDetail) => m.globalRoles.some(r => r.systemKey === 'ADMIN');

/** Combinación actual; 'OTRO' si tiene roles que esta pantalla no sabe representar. */
export function currentAssignment(m: MemberDetail, c: Catalog): Assignment | 'OTRO' {
  const others = m.globalRoles.some(r => r.id !== c.mostrador && !isInternal(r))
    || m.areas.some(a => a.roles.some(r => r.id !== c.bodega && !isInternal(r)))
    || m.areas.some(a => a.id !== c.vidrio && a.id !== c.aluminio && a.roles.length > 0);
  const mostrador = has(m.globalRoles, c.mostrador);
  const vidrio = has(areaRoles(m, c.vidrio), c.bodega);
  const aluminio = has(areaRoles(m, c.aluminio), c.bodega);
  if (others || (mostrador && (vidrio || aluminio))) return 'OTRO';
  if (mostrador) return 'MOSTRADOR';
  if (vidrio && aluminio) return 'BODEGA_AMBAS';
  if (vidrio) return 'BODEGA_VIDRIO';
  if (aluminio) return 'BODEGA_ALUMINIO';
  return 'NINGUNO';
}

/** Texto visible del rol de un miembro. */
export function assignmentLabel(m: MemberDetail, c: Catalog | null): string {
  if (isAdmin(m)) return 'Administración';
  if (!c) return 'Rol personalizado';
  const a = currentAssignment(m, c);
  if (a === 'OTRO') return 'Rol personalizado';
  if (a === 'NINGUNO') return 'Sin rol';
  return ASSIGNMENTS.find(x => x.value === a)!.label;
}

export type RoleUpdate = { areaId: string | null; roleIds: string[] };
/**
 * Peticiones PUT para pasar a `target`. Cada PUT reemplaza la lista completa de su ámbito, así que se
 * conservan los roles que no son Mostrador ni Bodega, y sólo se envían los ámbitos que cambian.
 */
export function planRoleChange(m: MemberDetail, c: Catalog, target: Assignment): RoleUpdate[] {
  const removals: RoleUpdate[] = []; const grants: RoleUpdate[] = [];
  const want = { global: target === 'MOSTRADOR', vidrio: target === 'BODEGA_VIDRIO' || target === 'BODEGA_AMBAS', aluminio: target === 'BODEGA_ALUMINIO' || target === 'BODEGA_AMBAS' };
  const plan = (areaId: string | null, current: RoleRef[], roleId: string, wanted: boolean) => {
    if (has(current, roleId) === wanted) return;
    const kept = current.filter(r => r.id !== roleId).map(r => r.id);
    (wanted ? grants : removals).push({ areaId, roleIds: wanted ? [...kept, roleId] : kept });
  };
  plan(null, m.globalRoles, c.mostrador, want.global);
  plan(c.vidrio, areaRoles(m, c.vidrio), c.bodega, want.vidrio);
  plan(c.aluminio, areaRoles(m, c.aluminio), c.bodega, want.aluminio);
  // Quitar antes de dar: si algo falla a medias, el miembro queda con menos acceso, nunca con más.
  return [...removals, ...grants];
}

export function rolePath(companyPrefix: string, membershipId: string, update: RoleUpdate): string {
  const member = `members/${encodeURIComponent(membershipId)}/roles`;
  return update.areaId ? `${companyPrefix}/areas/${encodeURIComponent(update.areaId)}/${member}` : `${companyPrefix}/${member}`;
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
/** Cuerpo de POST /invitations; lanza un Error con mensaje para el usuario si el formulario no es válido. */
export function invitationBody(email: string, target: Assignment, c: Catalog) {
  const normalized = email.trim().toLowerCase();
  if (!EMAIL.test(normalized) || normalized.length > 254) throw new Error('Escribe un correo válido.');
  if (target === 'NINGUNO') throw new Error('Elige un rol.');
  if (target === 'MOSTRADOR') return { email: normalized, roleIds: [c.mostrador], areaRoles: [] };
  const areas = target === 'BODEGA_AMBAS' ? [c.vidrio, c.aluminio] : [target === 'BODEGA_VIDRIO' ? c.vidrio : c.aluminio];
  return { email: normalized, roleIds: [], areaRoles: areas.map(areaId => ({ roleId: c.bodega, areaId })) };
}

/** Rol de una invitación tal como lo ve el usuario ("Bodega · Vidrio", "Mostrador"). */
export function invitationLabel(i: Pick<Invitation, 'roles' | 'areaRoles'>): string {
  const parts = i.roles.filter(r => !isInternal(r)).map(r => r.name);
  const byRole = new Map<string, string[]>();
  for (const ar of i.areaRoles) if (!isInternal(ar.role)) byRole.set(ar.role.name, [...(byRole.get(ar.role.name) ?? []), ar.area.name]);
  for (const [role, areas] of byRole) parts.push(`${role} · ${areas.join(' y ')}`);
  return parts.join(', ') || 'Sin rol';
}

/** Enlace para el empleado. El código va en la consulta, nunca en la ruta. */
export const invitationLink = (origin: string, code: string) => `${origin.replace(/\/$/, '')}/invitacion?codigo=${encodeURIComponent(code)}`;

/** Código tal como lo genera el servidor (43 caracteres base64url); tolera espacios al pegar. */
export function cleanCode(input: string): string | null {
  const code = input.replace(/\s+/g, '');
  return /^[A-Za-z0-9_-]{43}$/.test(code) ? code : null;
}

export const memberStatusLabels: Record<string, string> = { ACTIVE: 'Activo', INVITED: 'Invitado', SUSPENDED: 'Suspendido', REVOKED: 'Retirado' };
