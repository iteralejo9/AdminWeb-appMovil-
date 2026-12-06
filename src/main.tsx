import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { Access, COMPANY_KEY, Company, configured, EMAIL_KEY, Member, Product, session, tabReady } from './api';
import { errorMessage, isCompanyGone, type OnCompanyGone } from './errors.ts';
import { ApiError, NetworkError } from './session';
import { Reports } from './reports';
import { ProductEditor } from './product-editor';
import './style.css';

const labels: Record<string, string> = { GLASS: 'Vidrio', ALUMINUM: 'Aluminio', ACCESSORY: 'Accesorio', TOOL: 'Herramienta', OTHER: 'Otro', UNIT: 'Unidad', METER: 'Metro', SQUARE_METER: 'Metro cuadrado', KILOGRAM: 'Kilogramo', LITER: 'Litro', ACTIVE: 'Activo', INVITED: 'Invitado', SUSPENDED: 'Suspendido', REVOKED: 'Revocado' };
const prefix = (id: string) => `/companies/${encodeURIComponent(id)}`;
const money = (value: string, currency: string) => { try { return new Intl.NumberFormat('es-EC', { style: 'currency', currency }).format(Number(value)); } catch { return value; } };

function App() {
  const [authenticated, setAuthenticated] = useState(false);
  const [loading, setLoading] = useState(true);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [companiesRevision, setCompaniesRevision] = useState(0);
  const [company, setCompany] = useState('');
  const [access, setAccess] = useState<Access | null>(null);
  const [error, setError] = useState('');
  // Survives the company change it causes (error is cleared on every change).
  const [notice, setNotice] = useState('');
  const [reportsDenied, setReportsDenied] = useState(false);
  const denyReports = useCallback(() => setReportsDenied(true), []);
  const [email, setEmail] = useState(''); const [password, setPassword] = useState('');
  const [user, setUser] = useState(() => sessionStorage.getItem(EMAIL_KEY) ?? '');
  const [busy, setBusy] = useState(false);

  const companyGone = useCallback<OnCompanyGone>(e => {
    sessionStorage.removeItem(COMPANY_KEY);
    setCompany(''); setAccess(null);
    setNotice(errorMessage(e));
    setCompaniesRevision(v => v + 1);
  }, []);

  useEffect(() => {
    session.onExpired = () => { sessionStorage.removeItem(COMPANY_KEY); sessionStorage.removeItem(EMAIL_KEY); setUser(''); setAuthenticated(false); setCompany(''); setCompanies([]); setAccess(null); setNotice(''); setError('Tu sesión terminó. Vuelve a entrar.'); };
    if (!configured) { setLoading(false); return; }
    let active = true;
    (async () => {
      const { duplicate } = await tabReady;
      if (duplicate) { if (active) { setUser(''); setError('La sesión ya está abierta en otra pestaña. Inicia sesión para usar esta.'); } return; }
      try { const token = await session.restore(); if (active) setAuthenticated(!!token); }
      catch (e) {
        if (!active) return;
        sessionStorage.removeItem(EMAIL_KEY); setUser('');
        setError(e instanceof NetworkError ? 'No hay conexión con el servidor. Revisa que esté encendido y vuelve a iniciar sesión.' : 'Tu sesión terminó. Vuelve a entrar.');
      }
    })().finally(() => { if (active) setLoading(false); });
    return () => { active = false; session.onExpired = null; };
  }, []);
  useEffect(() => {
    if (!authenticated) return;
    let active = true;
    session.request('/companies').then(data => {
      if (!active) return;
      if (!Array.isArray(data)) throw new Error();
      setCompanies(data);
      const saved = sessionStorage.getItem(COMPANY_KEY);
      if (saved && data.some((item: Company) => item.id === saved)) setCompany(saved); else sessionStorage.removeItem(COMPANY_KEY);
    }).catch(e => { if (active) setError(errorMessage(e)); });
    return () => { active = false; };
  }, [authenticated, companiesRevision]);
  useEffect(() => {
    setAccess(null); setError(''); setReportsDenied(false);
    if (!company || !authenticated) return;
    let active = true;
    session.request(`${prefix(company)}/me/access`).then((data: Access) => {
      if (!active) return;
      if (data.companyId !== company || !Array.isArray(data.permissions) || !data.permissions.every(p => typeof p === 'string')) throw new Error();
      setAccess(data);
    }).catch(e => { if (!active) return; if (isCompanyGone(e)) companyGone(e); else setError(errorMessage(e)); });
    return () => { active = false; };
  }, [company, authenticated, companyGone]);
  async function login(e: React.FormEvent) {
    e.preventDefault(); if (busy) return; setBusy(true); setError('');
    try {
      await session.login(email, password);
      setPassword(''); sessionStorage.setItem(EMAIL_KEY, email); setUser(email); setNotice(''); setAuthenticated(true);
    } catch (err) { setError(errorMessage(err, 'login')); } finally { setBusy(false); }
  }
  async function logout() {
    sessionStorage.removeItem(COMPANY_KEY); sessionStorage.removeItem(EMAIL_KEY);
    setCompany(''); setAccess(null); setCompanies([]); setAuthenticated(false); setPassword(''); setEmail(''); setUser(''); setNotice('');
    const result = await session.logout();
    setError(!result.local ? 'No se pudo confirmar la limpieza de la sesión en este navegador.' : !result.remote ? 'No se pudo confirmar el cierre remoto de la sesión.' : '');
  }
  function selectCompany(id: string) {
    setAccess(null); setNotice(''); setCompany(id);
    if (id) sessionStorage.setItem(COMPANY_KEY, id); else sessionStorage.removeItem(COMPANY_KEY);
  }
  if (loading) return <main className="center"><p>Cargando sesión…</p></main>;
  if (!authenticated) return <main className="center"><section className="login card"><div className="brand-mark">V</div><p className="eyebrow">VIDRIALUMCONTROL</p><h1>Bienvenido de nuevo</h1><p className="muted">Ingresa para administrar tu negocio.</p>{!configured && <p className="error" role="alert">Configura la dirección segura de la API.</p>}{error && <p className="error" role="alert">{error}</p>}<form onSubmit={login}><label>Correo electrónico<input type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)}/></label><label>Contraseña<input type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)}/></label><button disabled={busy || !configured}>{busy ? 'Ingresando…' : 'Iniciar sesión'}</button></form></section></main>;
  const reportsAllowed = !reportsDenied && !!access?.permissions.includes('reports.read');
  const reports = (section: 'summary' | 'orders' | 'receivables' | 'sales') => <Reports key={company + section} company={company} section={section} allowed={reportsAllowed} deny={denyReports} onGone={companyGone}/>;
  return <div className="layout"><aside className="sidebar"><div className="brand"><span className="brand-mark">V</span><div><strong>VidriAlum</strong><small>Panel de administración</small></div></div><p className="nav-label">MENÚ PRINCIPAL</p><nav>{[['/', 'Resumen'], ['/catalogo', 'Catálogo'], ['/pedidos', 'Pedidos'], ['/cobrar', 'Por cobrar'], ['/equipo', 'Equipo'], ['/reportes', 'Reportes']].map(([to, name]) => <NavLink key={to} to={to} end={to === '/'}>{name}</NavLink>)}</nav><div className="side-foot">Tu negocio, en orden.</div></aside>
    <div className="workspace"><header><div><strong>Panel de administración</strong><div className="muted">Gestiona tu negocio desde un solo lugar</div></div><div className="header-actions"><span>{user || 'Usuario'}</span><label className="company-select">Empresa<select value={company} onChange={e => selectCompany(e.target.value)}><option value="">Selecciona una empresa</option>{companies.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label><button className="secondary" onClick={logout}>Cerrar sesión</button></div></header>
      <main className="content">{notice && <p className="error" role="alert">{notice}</p>}{error && <p className="error" role="alert">{error}</p>}{!company ? <section className="card empty"><h1>Elige una empresa</h1><p>Selecciona una empresa para comenzar.</p>{companies.length === 0 && <p className="muted">No hay empresas disponibles para esta cuenta.</p>}</section> : !access ? !error && <p>Cargando acceso…</p> : <Routes>
        <Route path="/" element={reports('summary')}/>
        <Route path="/pedidos" element={reports('orders')}/>
        <Route path="/cobrar" element={reports('receivables')}/>
        <Route path="/reportes" element={reports('sales')}/>
        <Route path="/catalogo" element={<Catalog key={company} company={company} access={access} onGone={companyGone}/>}/>
        <Route path="/equipo" element={<Team key={company} company={company} access={access} onGone={companyGone}/>}/>
        <Route path="*" element={<Navigate to="/" replace/>}/>
      </Routes>}</main></div></div>;
}

const emptyForm = { code: '', name: '', category: 'GLASS', unit: 'UNIT', salePrice: '', costPrice: '' };
function Catalog({ company, access, onGone }: { company: string; access: Access; onGone: OnCompanyGone }) {
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; }; }, []);
  const canRead = access.permissions.includes('inventory.read'); const canManage = access.permissions.includes('inventory.manage'); const canCost = access.permissions.includes('inventory.cost.read');
  const [items, setItems] = useState<Product[]>([]); const [state, setState] = useState('loading'); const [revision, setRevision] = useState(0); const [creating, setCreating] = useState(false); const [saving, setSaving] = useState(false); const [error, setError] = useState('');
  const [form, setForm] = useState(emptyForm);
  const [editing, setEditing] = useState<Product | null>(null);
  useEffect(() => {
    if (!canRead) { setState('denied'); return; }
    let active = true; setItems([]); setState('loading');
    session.request(`${prefix(company)}/products`).then(data => {
      if (!active) return;
      if (!Array.isArray(data)) throw new Error();
      setItems(data.map((p: Product) => { if (canCost) return p; const { costPrice: _ignored, ...safe } = p; return safe; }));
      setState('ready');
    }).catch(e => { if (!active) return; if (isCompanyGone(e)) { onGone(e); return; } setError(errorMessage(e)); setState('error'); });
    return () => { active = false; };
  }, [company, canRead, canCost, revision, onGone]);
  async function create(e: React.FormEvent) {
    e.preventDefault(); if (saving) return; setSaving(true); setError('');
    try {
      const { costPrice, ...rest } = form;
      // Mutations are never replayed automatically (requestOnce).
      await session.requestOnce(`${prefix(company)}/products`, { method: 'POST', body: JSON.stringify({ ...rest, ...(canCost && costPrice ? { costPrice } : {}) }) });
      if (!mounted.current) return;
      setForm(emptyForm); setCreating(false); setRevision(v => v + 1);
    } catch (err) {
      if (!mounted.current) return;
      if (isCompanyGone(err)) { onGone(err); return; }
      if (err instanceof ApiError && err.status === 401) {
        // Expired access token: the product was not created. Renew and let the user save again;
        // if renewal fails, session.onExpired already signed the user out.
        try { await session.recoverSession(); if (mounted.current) setError('Tu sesión se renovó. Vuelve a guardar el producto.'); } catch {}
        return;
      }
      setError(errorMessage(err, 'product'));
    } finally { if (mounted.current) setSaving(false); }
  }
  return <><div className="page-heading"><div><p className="eyebrow">GESTIÓN DE PRODUCTOS</p><h1>Catálogo</h1><p className="muted">Consulta y organiza los productos de tu empresa.</p></div>{canManage && <button onClick={() => { setCreating(!creating); setError(''); }}>{creating ? 'Cancelar' : '+ Nuevo producto'}</button>}</div>{error && <p className="error" role="alert">{error}</p>}{creating && canManage && <form className="card form-grid" onSubmit={create}><h2>Nuevo producto</h2><label>Código<input required maxLength={64} pattern="[A-Za-z0-9][A-Za-z0-9._-]*" value={form.code} onChange={e => setForm({ ...form, code: e.target.value })}/></label><label>Nombre<input required maxLength={160} value={form.name} onChange={e => setForm({ ...form, name: e.target.value })}/></label><label>Categoría<select value={form.category} onChange={e => setForm({ ...form, category: e.target.value })}>{['GLASS','ALUMINUM','ACCESSORY','TOOL','OTHER'].map(v => <option key={v} value={v}>{labels[v]}</option>)}</select></label><label>Unidad<select value={form.unit} onChange={e => setForm({ ...form, unit: e.target.value })}>{['UNIT','METER','SQUARE_METER','KILOGRAM','LITER'].map(v => <option key={v} value={v}>{labels[v]}</option>)}</select></label><label>Precio de venta<input required inputMode="decimal" pattern="(0|[1-9][0-9]{0,13})(\.[0-9]{1,4})?" placeholder="0.00" value={form.salePrice} onChange={e => setForm({ ...form, salePrice: e.target.value })}/></label>{canCost && <label>Costo (opcional)<input inputMode="decimal" pattern="(0|[1-9][0-9]{0,13})(\.[0-9]{1,4})?" placeholder="0.00" value={form.costPrice} onChange={e => setForm({ ...form, costPrice: e.target.value })}/></label>}<div><button disabled={saving}>{saving ? 'Guardando…' : 'Guardar producto'}</button></div></form>}{editing && canManage && <ProductEditor key={editing.id} company={company} product={editing} canCost={canCost} close={() => setEditing(null)} updated={() => setRevision(v => v + 1)}/>}<section className="card"><div className="section-heading"><div><h2>Productos</h2><p className="muted">Administra los productos de tu empresa.</p></div></div>{state === 'loading' ? <p>Cargando productos…</p> : state === 'denied' ? <p>No tienes acceso a esta sección.</p> : state === 'error' ? <button className="secondary" onClick={() => setRevision(v => v + 1)}>Reintentar</button> : items.length === 0 ? <p>No hay productos registrados.</p> : <div className="table-wrap"><table><thead><tr><th>Producto</th><th>Categoría</th><th>Unidad</th><th>Precio de venta</th>{canCost && <th>Costo</th>}{canManage && <th>Acciones</th>}</tr></thead><tbody>{items.map(p => <tr key={p.id}><td><strong>{p.name}</strong><small>{p.code}</small></td><td>{labels[p.category] || 'Otro'}</td><td>{labels[p.unit] || '—'}</td><td>{money(p.salePrice, p.currency)}</td>{canCost && <td>{p.costPrice != null ? money(p.costPrice, p.currency) : '—'}</td>}{canManage && <td><button type="button" className="secondary" onClick={() => setEditing(p)}>Editar</button></td>}</tr>)}</tbody></table></div>}</section></>;
}
function Team({ company, access, onGone }: { company: string; access: Access; onGone: OnCompanyGone }) {
  const allowed = access.permissions.includes('members.read'); const [members, setMembers] = useState<Member[]>([]); const [state, setState] = useState('loading'); const [error, setError] = useState(''); const [revision, setRevision] = useState(0);
  useEffect(() => {
    if (!allowed) { setState('denied'); return; }
    let active = true; setMembers([]); setState('loading');
    session.request(`${prefix(company)}/members`).then(data => { if (!active) return; if (!Array.isArray(data)) throw new Error(); setMembers(data); setState('ready'); })
      .catch(e => { if (!active) return; if (isCompanyGone(e)) { onGone(e); return; } setError(errorMessage(e)); setState('error'); });
    return () => { active = false; };
  }, [company, allowed, revision, onGone]);
  return <><div className="page-heading"><div><p className="eyebrow">PERSONAS</p><h1>Equipo</h1><p className="muted">Personas vinculadas a tu empresa.</p></div></div><section className="card"><h2>Integrantes</h2>{state === 'loading' ? <p>Cargando equipo…</p> : state === 'denied' ? <p>No tienes acceso a esta sección.</p> : state === 'error' ? <><p className="error" role="alert">{error}</p><button className="secondary" onClick={() => setRevision(v => v + 1)}>Reintentar</button></> : !members.length ? <p>No hay integrantes registrados.</p> : <div className="table-wrap"><table><thead><tr><th>Nombre</th><th>Estado</th></tr></thead><tbody>{members.map(m => <tr key={m.id}><td>{m.user.name}</td><td><span className="chip">{labels[m.status] || 'No disponible'}</span></td></tr>)}</tbody></table></div>}</section></>;
}
createRoot(document.getElementById('root')!).render(<BrowserRouter><App/></BrowserRouter>);
