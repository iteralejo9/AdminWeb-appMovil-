import React, { useCallback, useEffect, useRef, useState } from 'react';
import { validEmail } from './validation.ts';
import { session, type Access } from './api';
import { errorMessage, isCompanyGone, type OnCompanyGone } from './errors';
import { ApiError, NetworkError } from './session';
import {
  ASSIGNMENTS, ROLE_HINTS, assignmentLabel, catalog, cleanCode, currentAssignment, invitationBody, invitationLabel, invitationLink,
  isAdmin, memberStatusLabels, planRoleChange, rolePath, type Area, type Assignment, type Catalog, type Invitation, type MemberDetail, type Role,
} from './team';

const prefix = (id: string) => `/companies/${encodeURIComponent(id)}`;
const day = (iso: string) => new Intl.DateTimeFormat('es-EC', { dateStyle: 'medium', timeZone: 'America/Guayaquil' }).format(new Date(iso));

type Confirm = { title: string; text: string; verb: string; danger: boolean; run: () => Promise<string> };
type Created = { email: string; role: string; code: string; expiresAt: string };

/** Modal accesible: foco atrapado por el navegador (showModal), Esc cancela. */
function ConfirmDialog({ confirm, busy, cancel, accept }: { confirm: Confirm; busy: boolean; cancel: () => void; accept: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const d = ref.current; if (d && !d.open) d.showModal(); return () => d?.close(); }, []);
  return <dialog ref={ref} className="dialog" aria-labelledby="confirm-title" onCancel={e => { e.preventDefault(); if (!busy) cancel(); }}>
    <h2 id="confirm-title">{confirm.title}</h2><p>{confirm.text}</p>
    <div className="dialog-actions"><button type="button" className="secondary" disabled={busy} onClick={cancel}>Cancelar</button>
      <button type="button" className={confirm.danger ? 'danger' : ''} disabled={busy} onClick={accept}>{busy ? 'Guardando…' : confirm.verb}</button></div>
  </dialog>;
}

function CopyButton({ text, label }: { text: string; label: string }) {
  const [state, setState] = useState<'idle' | 'ok' | 'fail'>('idle');
  async function copy() {
    try { await navigator.clipboard.writeText(text); setState('ok'); } catch { setState('fail'); }
  }
  return <button type="button" className="secondary" onClick={copy} aria-live="polite">{state === 'ok' ? 'Copiado ✓' : state === 'fail' ? 'Selecciona y copia a mano' : label}</button>;
}

export function Team({ company, access, onGone }: { company: string; access: Access; onGone: OnCompanyGone }) {
  const can = (p: string) => access.permissions.includes(p);
  const canRead = can('members.read'), canInvite = can('members.invite'), canAssign = can('assignments.manage'), canStatus = can('members.manage');
  const base = prefix(company);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const [state, setState] = useState<'loading' | 'ready' | 'error' | 'denied'>('loading');
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(v => v + 1), []);
  const [cat, setCat] = useState<Catalog | null>(null);
  const [members, setMembers] = useState<MemberDetail[]>([]);
  const [invitations, setInvitations] = useState<Invitation[]>([]);
  const [error, setError] = useState(''); const [notice, setNotice] = useState('');
  const [confirm, setConfirm] = useState<Confirm | null>(null); const [busy, setBusy] = useState(false);
  const [inviting, setInviting] = useState(false); const [created, setCreated] = useState<Created | null>(null);

  useEffect(() => {
    if (!canRead && !canInvite) { setState('denied'); return; }
    // Refreshes after a change keep the current table on screen (no flicker, no lost scroll).
    let active = true; setState(s => s === 'ready' ? s : 'loading');
    (async () => {
      const [roles, areas, list, invites] = await Promise.all([
        canAssign || canInvite ? session.request(`${base}/roles`) as Promise<Role[]> : Promise.resolve([] as Role[]),
        can('areas.read') ? session.request(`${base}/areas`) as Promise<Area[]> : Promise.resolve([] as Area[]),
        canRead ? session.request(`${base}/members`) as Promise<{ id: string }[]> : Promise.resolve([]),
        canInvite ? session.request(`${base}/invitations`) as Promise<Invitation[]> : Promise.resolve([] as Invitation[]),
      ]);
      if (![roles, areas, list, invites].every(Array.isArray)) throw new Error();
      // The list has no roles; the detail does. Teams are small, so one request per person is fine.
      const details: MemberDetail[] = await Promise.all(list.map(m => session.request(`${base}/members/${encodeURIComponent(m.id)}`)));
      if (!active) return;
      setCat(catalog(roles, areas)); setMembers(details); setInvitations(invites); setState('ready');
    })().catch(e => { if (!active) return; if (isCompanyGone(e)) { onGone(e); return; } setError(errorMessage(e)); setState('error'); });
    return () => { active = false; };
  }, [company, canRead, canInvite, canAssign, revision, onGone]);

  // Leaving the page while the code is on screen loses it for good.
  useEffect(() => {
    if (!created) return;
    const warn = (e: BeforeUnloadEvent) => { e.preventDefault(); };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [created]);

  /** Mutation failures. Nothing is retried automatically: the user decides after reading the list again. */
  async function failed(err: unknown, uncertain: string) {
    if (err instanceof ApiError && err.status === 401) {
      try { await session.recoverSession(); if (mounted.current) setError('Tu sesión se renovó. Vuelve a intentarlo.'); } catch {}
      return;
    }
    if (err instanceof ApiError && err.status === 404) {
      // Either the company is gone or only that person or invitation is: ask again to tell them apart.
      try { await session.request(`${base}/me/access`); if (mounted.current) { setError('Esa persona o invitación ya no existe. La lista se actualizó.'); reload(); } }
      catch (again) { if (isCompanyGone(again)) onGone(again); else if (mounted.current) setError(errorMessage(again)); }
      return;
    }
    if (isCompanyGone(err)) { onGone(err); return; }
    if (!mounted.current) return;
    if (err instanceof NetworkError) { setError(uncertain); reload(); return; }
    setError(errorMessage(err, 'team')); reload();
  }
  async function runConfirm() {
    if (!confirm || busy) return;
    setBusy(true); setError(''); setNotice('');
    try { const message = await confirm.run(); if (mounted.current) { setNotice(message); setConfirm(null); reload(); } }
    catch (err) { if (mounted.current) setConfirm(null); await failed(err, 'No se pudo confirmar el cambio. Revisa la lista antes de repetirlo.'); }
    finally { if (mounted.current) setBusy(false); }
  }

  function askRole(m: MemberDetail, target: Assignment) {
    if (!cat) return;
    const label = target === 'NINGUNO' ? '' : ASSIGNMENTS.find(a => a.value === target)!.label;
    const updates = planRoleChange(m, cat, target);
    if (!updates.length) return;
    setConfirm(target === 'NINGUNO'
      ? { title: `¿Quitar el rol de ${m.user.name}?`, text: 'Seguirá en la empresa, pero no podrá ver ni hacer nada hasta que le asignes otro rol.', verb: 'Quitar rol', danger: true,
          run: async () => { for (const u of updates) await session.requestOnce(rolePath(base, m.membershipId, u), { method: 'PUT', body: JSON.stringify({ roleIds: u.roleIds }) }); return `${m.user.name} ya no tiene rol.`; } }
      : { title: `¿Cambiar el rol de ${m.user.name}?`, text: `Pasará a ${label}. ${target === 'MOSTRADOR' ? ROLE_HINTS.Mostrador : ROLE_HINTS.Bodega}`, verb: 'Cambiar rol', danger: false,
          run: async () => { for (const u of updates) await session.requestOnce(rolePath(base, m.membershipId, u), { method: 'PUT', body: JSON.stringify({ roleIds: u.roleIds }) }); return `${m.user.name} ahora es ${label}.`; } });
  }
  function askStatus(m: MemberDetail, status: 'SUSPENDED' | 'ACTIVE') {
    const suspend = status === 'SUSPENDED';
    setConfirm({
      title: suspend ? `¿Suspender a ${m.user.name}?` : `¿Reactivar a ${m.user.name}?`,
      text: suspend ? 'No podrá entrar a esta empresa hasta que la reactives. Conserva su rol.' : 'Volverá a entrar con el rol que tenía.',
      verb: suspend ? 'Suspender' : 'Reactivar', danger: suspend,
      run: async () => { await session.requestOnce(`${base}/members/${encodeURIComponent(m.membershipId)}/status`, { method: 'PATCH', body: JSON.stringify({ status }) }); return suspend ? `${m.user.name} quedó suspendido.` : `${m.user.name} está activo otra vez.`; },
    });
  }
  function askRevoke(i: Invitation) {
    setConfirm({ title: `¿Revocar la invitación de ${i.email}?`, text: 'El código dejará de servir. Puedes crear otra invitación después.', verb: 'Revocar invitación', danger: true,
      run: async () => { await session.requestOnce(`${base}/invitations/${encodeURIComponent(i.id)}/revoke`, { method: 'POST', body: '{}' }); return `Invitación de ${i.email} revocada.`; } });
  }

  if (state === 'denied') return <><Heading/><section className="card empty" role="alert"><h2>No tienes acceso a esta sección.</h2></section></>;
  const pending = invitations.filter(i => i.status === 'PENDIENTE');
  return <>
    <Heading action={canInvite && cat && !inviting && !created ? <button onClick={() => { setInviting(true); setNotice(''); setError(''); }}>+ Invitar empleado</button> : null}/>
    {notice && <p className="notice" role="status">{notice}</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {confirm && <ConfirmDialog confirm={confirm} busy={busy} cancel={() => setConfirm(null)} accept={runConfirm}/>}
    {created && <CodeCard created={created} done={() => setCreated(null)}/>}
    {inviting && cat && <InviteForm base={base} cat={cat} cancel={() => setInviting(false)}
      created={c => { setInviting(false); setCreated(c); reload(); }} failed={failed}/>}
    {state === 'loading' ? <section className="card"><p role="status">Cargando equipo…</p></section>
      : state === 'error' ? <section className="card"><p>No se pudo cargar el equipo.</p><button className="secondary" onClick={reload}>Reintentar</button></section>
      : <>
        {state === 'ready' && canInvite && !cat && <p className="error" role="alert">Esta empresa no tiene los roles Mostrador y Bodega o las áreas Vidrio y Aluminio activas.</p>}
        {canRead && <Members members={members} me={access.membershipId} cat={cat} canAssign={canAssign} canStatus={canStatus} askRole={askRole} askStatus={askStatus}/>}
        {canInvite && <section className="card stack"><div className="section-heading"><h2>Invitaciones pendientes</h2><p className="muted">Códigos entregados que aún no se han usado.</p></div>
          {!pending.length ? <p className="muted">No hay invitaciones pendientes.</p>
            : <div className="table-wrap"><table><thead><tr><th>Correo</th><th>Rol</th><th>Vence</th><th><span className="sr-only">Acciones</span></th></tr></thead><tbody>
              {pending.map(i => <tr key={i.id}><td>{i.email}</td><td>{invitationLabel(i)}</td><td>{day(i.expiresAt)}</td>
                <td><button type="button" className="danger-outline" onClick={() => askRevoke(i)} aria-label={`Revocar la invitación de ${i.email}`}>Revocar</button></td></tr>)}
            </tbody></table></div>}
        </section>}
      </>}
  </>;
}

function Heading({ action }: { action?: React.ReactNode }) {
  return <div className="page-heading"><div><p className="eyebrow">PERSONAS</p><h1>Equipo</h1><p className="muted">Invita empleados y decide qué puede ver cada uno.</p></div>{action}</div>;
}

function Members({ members, me, cat, canAssign, canStatus, askRole, askStatus }: {
  members: MemberDetail[]; me: string | undefined; cat: Catalog | null; canAssign: boolean; canStatus: boolean;
  askRole: (m: MemberDetail, a: Assignment) => void; askStatus: (m: MemberDetail, s: 'SUSPENDED' | 'ACTIVE') => void;
}) {
  const visible = members.filter(m => m.status !== 'REVOKED');
  return <section className="card stack"><div className="section-heading"><h2>Integrantes</h2></div>
    {!visible.length ? <p className="muted">Todavía no hay integrantes.</p> : <div className="table-wrap"><table>
      <thead><tr><th>Nombre</th><th>Rol</th><th>Estado</th><th><span className="sr-only">Acciones</span></th></tr></thead>
      <tbody>{visible.map(m => {
        const self = m.membershipId === me; const admin = isAdmin(m);
        const current = cat ? currentAssignment(m, cat) : 'OTRO';
        const editable = !self && !admin && m.status === 'ACTIVE';
        return <tr key={m.membershipId}>
          <td><strong>{m.user.name}</strong>{self && <small>Tú</small>}</td>
          <td>{editable && canAssign && cat
            ? <select aria-label={`Rol de ${m.user.name}`} value={current} onChange={e => askRole(m, e.target.value as Assignment)}>
                {current === 'OTRO' && <option value="OTRO" disabled>Rol personalizado</option>}
                {current === 'NINGUNO' && <option value="NINGUNO" disabled>Sin rol</option>}
                {ASSIGNMENTS.map(a => <option key={a.value} value={a.value}>{a.label}</option>)}
              </select>
            : assignmentLabel(m, cat)}</td>
          <td><span className={`chip status-${m.status.toLowerCase()}`}>{memberStatusLabels[m.status] ?? 'No disponible'}</span></td>
          <td><div className="row-actions">
            {editable && canAssign && cat && current !== 'NINGUNO' && <button type="button" className="danger-outline" onClick={() => askRole(m, 'NINGUNO')} aria-label={`Quitar el rol de ${m.user.name}`}>Quitar rol</button>}
            {!self && !admin && canStatus && m.status === 'ACTIVE' && <button type="button" className="danger-outline" onClick={() => askStatus(m, 'SUSPENDED')} aria-label={`Suspender a ${m.user.name}`}>Suspender</button>}
            {!self && !admin && canStatus && m.status === 'SUSPENDED' && <button type="button" className="secondary" onClick={() => askStatus(m, 'ACTIVE')} aria-label={`Reactivar a ${m.user.name}`}>Reactivar</button>}
          </div></td>
        </tr>;
      })}</tbody></table></div>}
  </section>;
}

function InviteForm({ base, cat, cancel, created, failed }: {
  base: string; cat: Catalog; cancel: () => void; created: (c: Created) => void; failed: (err: unknown, uncertain: string) => Promise<void>;
}) {
  const [email, setEmail] = useState(''); const [role, setRole] = useState<'Mostrador' | 'Bodega' | ''>(''); const [area, setArea] = useState<'VIDRIO' | 'ALUMINIO' | 'AMBAS'>('VIDRIO');
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const lock = useRef(false);
  const target: Assignment = role === 'Mostrador' ? 'MOSTRADOR' : role === 'Bodega' ? (area === 'AMBAS' ? 'BODEGA_AMBAS' : area === 'VIDRIO' ? 'BODEGA_VIDRIO' : 'BODEGA_ALUMINIO') : 'NINGUNO';
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (lock.current) return; setMessage('');
    let body: ReturnType<typeof invitationBody>;
    try { body = invitationBody(email, target, cat); } catch (err) { setMessage((err as Error).message); return; }
    lock.current = true; setBusy(true);
    try {
      const r = await session.requestOnce(`${base}/invitations`, { method: 'POST', body: JSON.stringify(body) }) as { code?: string; email: string; expiresAt: string };
      if (typeof r?.code !== 'string') throw new Error();
      created({ email: r.email, code: r.code, expiresAt: r.expiresAt, role: ASSIGNMENTS.find(a => a.value === target)!.label });
    } catch (err) {
      await failed(err, 'No se pudo confirmar si la invitación se creó. Revisa las pendientes antes de repetirla.');
    } finally { lock.current = false; setBusy(false); }
  }
  return <form className="card form-grid" onSubmit={submit} noValidate>
    <h2>Invitar empleado</h2>
    <label className="full">Correo del empleado<input type="email" autoComplete="off" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} aria-describedby="invite-email-help" aria-invalid={!!email && !validEmail(email)}/>
      <small id="invite-email-help">{email && !validEmail(email) ? 'Escribe un correo válido, sin espacios internos.' : 'Debe entrar con este mismo correo para aceptar.'}</small></label>
    <fieldset className="full choices"><legend>Rol</legend>
      {(['Mostrador', 'Bodega'] as const).map(r => <label key={r} className="choice"><input type="radio" name="role" checked={role === r} onChange={() => setRole(r)}/><span><strong>{r}</strong><small>{ROLE_HINTS[r]}</small></span></label>)}
    </fieldset>
    {role === 'Bodega' && <fieldset className="full choices"><legend>Área de Bodega</legend>
      {([['VIDRIO', 'Vidrio'], ['ALUMINIO', 'Aluminio'], ['AMBAS', 'Vidrio y Aluminio']] as const).map(([v, l]) => <label key={v} className="choice"><input type="radio" name="area" checked={area === v} onChange={() => setArea(v)}/><span><strong>{l}</strong></span></label>)}
    </fieldset>}
    {message && <p className="error full" role="alert">{message}</p>}
    <div className="full dialog-actions start"><button disabled={busy || !validEmail(email) || !role}>{busy ? 'Creando…' : 'Crear invitación'}</button><button type="button" className="secondary" onClick={cancel} disabled={busy}>Cancelar</button></div>
  </form>;
}

function CodeCard({ created, done }: { created: Created; done: () => void }) {
  const link = invitationLink(window.location.origin, created.code);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { heading.current?.focus(); }, []);
  return <section className="card stack code-card" aria-labelledby="code-title">
    <h2 id="code-title" ref={heading} tabIndex={-1}>Invitación creada para {created.email}</h2>
    <p>Rol: <strong>{created.role}</strong> · Vence el {day(created.expiresAt)}</p>
    <p className="warning" role="alert"><strong>Este código no se volverá a mostrar.</strong> Cópialo ahora y entrégaselo a la persona. Si lo pierdes, revoca la invitación y crea otra.</p>
    <output className="code" aria-label="Código de invitación">{created.code}</output>
    <div className="row-actions"><CopyButton text={created.code} label="Copiar código"/><CopyButton text={link} label="Copiar enlace"/></div>
    <p className="muted">El empleado entra con {created.email}, abre el enlace o pega el código en «Tengo un código».</p>
    <div><button type="button" onClick={done}>Listo, ya lo copié</button></div>
  </section>;
}

/** /invitacion: el empleado, con su sesión iniciada, pega el código o llega por el enlace. */
export function AcceptInvitation({ user, accepted }: { user: string; accepted: (companyId: string) => void }) {
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get('codigo') ?? '');
  const [message, setMessage] = useState(''); const [busy, setBusy] = useState(false); const lock = useRef(false);
  const [joined, setJoined] = useState<{ companyId: string; companyName: string } | null>(null);
  // Keep the secret out of the address bar and the history once it has been read.
  useEffect(() => { if (window.location.search) window.history.replaceState(window.history.state, '', window.location.pathname); }, []);
  async function submit(e: React.FormEvent) {
    e.preventDefault(); if (lock.current) return; setMessage('');
    const clean = cleanCode(code);
    if (!clean) { setMessage('El código tiene 43 letras, números, guiones o guiones bajos. Revísalo.'); return; }
    lock.current = true; setBusy(true);
    try {
      const r = await session.requestOnce('/invitations/accept', { method: 'POST', body: JSON.stringify({ code: clean }) }) as { companyId: string; companyName: string };
      if (typeof r?.companyId !== 'string') throw new Error();
      setCode(''); setJoined(r);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) { try { await session.recoverSession(); setMessage('Tu sesión se renovó. Vuelve a intentarlo.'); } catch {} }
      else setMessage(err instanceof NetworkError ? 'No se pudo confirmar. Revisa si la empresa ya aparece en tu lista antes de repetir.' : errorMessage(err, 'accept'));
    } finally { lock.current = false; setBusy(false); }
  }
  if (joined) return <section className="card stack narrow" role="status"><p className="eyebrow">INVITACIÓN ACEPTADA</p><h1>Te uniste a {joined.companyName}</h1>
    <p className="muted">Verás sólo las secciones de tu rol.</p><div><button type="button" onClick={() => accepted(joined.companyId)}>Ir a {joined.companyName}</button></div></section>;
  return <form className="card stack narrow" onSubmit={submit} noValidate><p className="eyebrow">INVITACIÓN</p><h1>Unirme a una empresa</h1>
    <p className="muted">Usa la cuenta con el correo al que te invitaron{user ? <> (ahora estás como <strong>{user}</strong>)</> : null}.</p>
    <label>Código de invitación<input value={code} onChange={e => setCode(e.target.value)} autoComplete="off" spellCheck={false} className="mono"/></label>
    {message && <p className="error" role="alert">{message}</p>}
    <div><button disabled={busy}>{busy ? 'Aceptando…' : 'Aceptar invitación'}</button></div></form>;
}
