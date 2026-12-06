import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Access, Company, configured, Member, Product, session } from './api';
import { ApiError } from './session';
import { Reports } from './reports';
import './style.css';

const message = (e: unknown) => e instanceof ApiError && e.status === 403 ? 'No tienes acceso a esta sección.' : e instanceof ApiError && e.status === 401 ? 'Tu sesión terminó. Vuelve a entrar.' : 'No se pudo completar la solicitud. Intenta de nuevo.';
const labels: Record<string, string> = { GLASS: 'Vidrio', ALUMINUM: 'Aluminio', ACCESSORY: 'Accesorio', TOOL: 'Herramienta', OTHER: 'Otro', UNIT: 'Unidad', METER: 'Metro', SQUARE_METER: 'Metro cuadrado', KILOGRAM: 'Kilogramo', LITER: 'Litro', ACTIVE: 'Activo', INVITED: 'Invitado', SUSPENDED: 'Suspendido', REVOKED: 'Revocado' };
const prefix = (id: string) => `/companies/${encodeURIComponent(id)}`;
const money = (value: string, currency: string) => { try { return new Intl.NumberFormat('es-EC', { style: 'currency', currency }).format(Number(value)); } catch { return value; } };

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [company, setCompany] = useState('');
  const [access, setAccess] = useState<Access | null>(null);
  const [error, setError] = useState('');
  const [reportsDenied, setReportsDenied] = useState(false);
  const denyReports = useCallback(() => setReportsDenied(true), []);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    session.onExpired = () => { sessionStorage.removeItem('vidrialum_company'); setAuthenticated(false); setCompany(''); setCompanies([]); setAccess(null); setError('Tu sesión terminó. Vuelve a entrar.'); };
    if (!configured) { setLoading(false); return; }
    session.restore().then(token => setAuthenticated(!!token)).catch(() => setError('Tu sesión terminó. Vuelve a entrar.')).finally(() => setLoading(false));
    return () => { session.onExpired = null; };
  }, []);
  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    session.request('/companies').then(data => { if (active) { if (!Array.isArray(data)) throw new Error(); setCompanies(data); const saved = sessionStorage.getItem('vidrialum_company'); if (saved && data.some((item: Company) => item.id === saved)) setCompany(saved); else sessionStorage.removeItem('vidrialum_company'); } }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [authenticated]);
  useEffect(() => {
    setAccess(null); setError(''); setReportsDenied(false);
    if (!company || !authenticated) return;
    let active = true;
    session.request(`${prefix(company)}/me/access`).then((data: Access) => {
      if (!active) return;
      if (data.companyId !== company || !Array.isArray(data.permissions) || !data.permissions.every(p => typeof p === 'string')) throw new Error();
      setAccess(data);
    }).catch(e => { if (active) setError(message(e)); });
    return () => { active = false; };
  }, [company, authenticated]);
  async function login(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setError('');
    try { await session.login(email, password); setPassword(''); setAuthenticated(true); } catch (err) { setError(message(err)); } finally { setBusy(false); }
  }
  async function logout() { sessionStorage.removeItem('vidrialum_company'); setCompany(''); setAccess(null); setCompanies([]); setAuthenticated(false); setPassword(''); setEmail(''); const result = await session.logout(); setError(!result.local ? 'No se pudo confirmar la limpieza de la sesión en este navegador.' : !result.remote ? 'No se pudo confirmar el cierre remoto de la sesión.' : ''); }
  if (loading) return <main className="center"><p>Cargando sesión…</p></main>;
  if (!authenticated) return <main className="center"><section className="login card"><div className="brand-mark">V</div><p className="eyebrow">VIDRIALUMCONTROL</p><h1>Bienvenido de nuevo</h1><p className="muted">Ingresa para administrar tu negocio.</p>{!configured && <p className="error" role="alert">Configura la dirección segura de la API.</p>}{error && <p className="error" role="alert">{error}</p>}<form onSubmit={login}><label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}/></label><label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/></label><button disabled={busy || !configured}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</button></form></section></main>;
  return <div className="layout"><aside className="sidebar"><div className="brand"><span className="brand-mark">V</span><div><strong>VidriAlum</strong><small>Panel de administración</small></div></div><p className="nav-label">MENÚ PRINCIPAL</p><nav>{[['/', 'Resumen'], ['/catalogo', 'Catálogo'], ['/pedidos', 'Pedidos'], ['/cobrar', 'Por cobrar'], ['/equipo', 'Equipo'], ['/reportes', 'Reportes']].map(([to, name]) => <NavLink key={to} to={to} end={to === '/'}>{name}</NavLink>)}</nav><div className="side-foot">Tu negocio, en orden.</div></aside><div className="workspace"><header><div><strong>Panel de administración</strong><div className="muted">Gestiona tu negocio desde un solo lugar</div></div><div className="header-actions"><span>{email || "Usuario"}</span><label className="company-select">Empresa<select value={company} onChange={e => { setAccess(null); setCompany(e.target.value); if (e.target.value) sessionStorage.setItem('vidrialum_company', e.target.value); else sessionStorage.removeItem('vidrialum_company'); }}><option value="">Selecciona una empresa</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className="secondary" onClick={logout}>Cerrar sesión</button></div></header><main className="content">{error && <p className="error" role="alert">{error}</p>}{!company ? <section className="card empty"><h1>Elige una empresa</h1><p>Selecciona una empresa para comenzar.</p>{companies.length === 0 && <p className="muted">No hay empresas disponibles para esta cuenta.</p>}</section> : !access ? !error && <p>Cargando acceso…</p> : <Routes><Route path="/" element={<Reports key={company + "summary"} company={company} section="summary" allowed={!reportsDenied && access.permissions.includes("reports.read")} deny={denyReports}/>}/><Route path="/pedidos" element={<Reports key={company + "orders"} company={company} section="orders" allowed={!reportsDenied && access.permissions.includes("reports.read")} deny={denyReports}/>}/><Route path="/cobrar" element={<Reports key={company + "receivables"} company={company} section="receivables" allowed={!reportsDenied && access.permissions.includes("reports.read")} deny={denyReports}/>}/><Route path="/reportes" element={<Reports key={company + "sales"} company={company} section="sales" allowed={!reportsDenied && access.permissions.includes("reports.read")} deny={denyReports}/>}/><Route path="/catalogo" element={<Catalog key={company} company={company} access={access}/>}/><Route path="/equipo" element={<Team key={company} company={company} access={access}/>}/><Route path="*" element={<Navigate to="/" replace/>}/></Routes>}</main></div></div>;
}
function Catalog({ company, access }: { company: string; access: Access }) {
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const canRead = access.permissions.includes('inventory.read'); const canManage = access.permissions.includes('inventory.manage'); const canCost = access.permissions.includes('inventory.cost.read');
  const [items, setItems] = useState<Product[]>([]); const [state, setState] = useState('loading'); const [revision, setRevision] = useState(0); const [creating, setCreating] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const [form, setForm] = useState({ code: '', name: '', category: 'GLASS', unit: 'UNIT', salePrice: '', costPrice: '' });
  useEffect(() => { if (!canRead) { setState('denied'); return; } let active = true; setItems([]); setState('loading'); session.request(`${prefix(company)}/products`).then(data => { if (!active) return; if (!Array.isArray(data)) throw new Error(); setItems(data.map((p: Product) => { if (canCost) return p; const { costPrice: _ignored, ...safe } = p; return safe; })); setState('ready'); }).catch(e => { if (active) { setError(message(e)); setState('error'); } }); return () => { active = false; }; }, [company, canRead, canCost, revision]);
  async function create(e: React.FormEvent) { e.preventDefault(); if (saving) return; setSaving(true); setError(''); try { const { costPrice, ...rest } = form; await session.requestOnce(`${prefix(company)}/products`, { method: 'POST', body: JSON.stringify({ ...rest, ...(canCost && costPrice ? { costPrice } : {}) }) }); if (!mounted.current) return; setForm({ code: '', name: '', category: 'GLASS', unit: 'UNIT', salePrice: '', costPrice: '' }); setCreating(false); setRevision(v => v + 1); } catch (e) { if (!mounted.current) return; if (e instanceof ApiError && [401, 403, 404].includes(e.status)) { setItems([]); setCreating(false); setState('denied'); if (e.status === 401) { await session.logout(); session.onExpired?.(); } } setError(message(e)); } finally { setSaving(false); } }
  return <><div className="page-heading"><div><p className="eyebrow">GESTIÓN DE PRODUCTOS</p><h1>Catálogo</h1><p className="muted">Consulta y organiza los productos de tu empresa.</p></div>{canManage && <button onClick={() => { setCreating(!creating); setError(''); }}>{creating ? 'Cancelar' : '+ Nuevo producto'}</button>}</div>{error && <p className="error" role="alert">{error}</p>}{creating && canManage && <form className="card form-grid" onSubmit={create}><h2>Nuevo producto</h2><label>Código<input required maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]*" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })}/></label><label>Nombre<input required maxLength={160} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>Categoría<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{['GLASS','ALUMINUM','ACCESSORY','TOOL','OTHER'].map(v => <option key={v} value={v}>{labels[v]}</option>)}</select></label><label>Unidad<select value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })}>{['UNIT','METER','SQUARE_METER','KILOGRAM','LITER'].map(v => <option key={v} value={v}>{labels[v]}</option>)}</select></label><label>Precio de venta<input required inputMode="decimal" pattern="(0|[1-9][0-9]{0,13})(\.[0-9]{1,4})?" placeholder="0.00" value={form.salePrice} onChange={e => setForm({ ...form, salePrice: e.target.value })}/></label>{canCost && <label>Costo (opcional)<input inputMode="decimal" pattern="(0|[1-9][0-9]{0,13})(\.[0-9]{1,4})?" placeholder="0.00" value={form.costPrice} onChange={e => setForm({ ...form, costPrice: e.target.value })}/></label>}<div><button disabled={saving}>{saving ? 'Guardando…' : 'Guardar producto'}</button></div></form>}<section className="card"><div className="section-heading"><div><h2>Productos</h2><p className="muted">La edición de productos aún no está disponible.</p></div></div>{state === 'loading' ? <p>Cargando productos…</p> : state === 'denied' ? <p>No tienes acceso a esta sección.</p> : state === 'error' ? <button className="secondary" onClick={() => setRevision(v => v + 1)}>Reintentar</button> : items.length === 0 ? <p>No hay productos registrados.</p> : <div className="table-wrap"><table><thead><tr><th>Producto</th><th>Categoría</th><th>Unidad</th><th>Precio de venta</th>{canCost && <th>Costo</th>}</tr></thead><tbody>{items.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small>{p.code}</small></td><td>{labels[p.category] || 'Otro'}</td><td>{labels[p.unit] || '—'}</td><td>{money(p.salePrice, p.currency)}</td>{canCost && <td>{p.costPrice != null ? money(p.costPrice, p.currency) : '—'}</td>}</tr>)}</tbody></table></div>}</section></>;
}
function Team({ company, access }: { company: string; access: Access }) {
  const allowed = access.permissions.includes('members.read'); const [members, setMembers] = useState<Member[]>([]); const [state, setState] = useState('loading'); const [error, setError] = useState(''); const [revision, setRevision] = useState(0);
  useEffect(() => { if (!allowed) { setState('denied'); return; } let active = true; setMembers([]); setState('loading'); session.request(`${prefix(company)}/members`).then(data => { if (!active) return; if (!Array.isArray(data)) throw new Error(); setMembers(data); setState('ready'); }).catch(e => { if (active) { setError(message(e)); setState('error'); } }); return () => { active = false; }; }, [company, allowed, revision]);
  return <><div className="page-heading"><div><p className="eyebrow">PERSONAS</p><h1>Equipo</h1><p className="muted">Personas vinculadas a tu empresa.</p></div></div><section className="card"><h2>Integrantes</h2>{state === 'loading' ? <p>Cargando equipo…</p> : state === 'denied' ? <p>No tienes acceso a esta sección.</p> : state === 'error' ? <><p className="error" role="alert">{error}</p><button className="secondary" onClick={() => setRevision(v => v + 1)}>Reintentar</button></> : !members.length ? <p>No hay integrantes registrados.</p> : <div className="table-wrap"><table><thead><tr><th>Nombre</th><th>Estado</th></tr></thead><tbody>{members.map(m => <tr key={m.id}><td>{m.user.name}</td><td><span className="chip">{labels[m.status] || 'No disponible'}</span></td></tr>)}</tbody></table></div>}</section></>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><App/></BrowserRouter>);
