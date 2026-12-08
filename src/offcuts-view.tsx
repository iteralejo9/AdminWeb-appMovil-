import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { session, type Access } from './api';
import { errorMessage, isCompanyGone, type OnCompanyGone } from './errors';
import { ApiError } from './session';
import { canOffcut, emptyFilters, offcutQuery, sizeCm, type Filters, type Offcut } from './offcuts';
import { captureOffcutAction, confirmOffcutAction, type OffcutContext } from './offcut-context';

export function Offcuts({ company, access, onGone, context }: { company: string; access: Access; onGone: OnCompanyGone; context: OffcutContext }) {
  const readable = canOffcut(access, 'offcuts.read');
  const base = `/companies/${encodeURIComponent(company)}/offcuts`;
  const [form, setForm] = useState<Filters>(emptyFilters);
  const [query, setQuery] = useState(() => offcutQuery(emptyFilters));
  const [revision, setRevision] = useState(0);
  const [items, setItems] = useState<Offcut[]>([]);
  const [products, setProducts] = useState<Offcut['product'][]>([]);
  const [state, setState] = useState('loading');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const mounted = useRef(false);
  const lock = useRef(false);
  const accessRef = useRef(access); accessRef.current = access;
  const listGeneration = useRef(0);
  useLayoutEffect(() => { mounted.current = true; return () => { mounted.current = false; listGeneration.current++; }; }, []);
  useEffect(() => {
    if (!readable) { setState('denied'); return; }
    const generation = ++listGeneration.current;
    const inScope = captureOffcutAction(context, session, () => mounted.current && canOffcut(accessRef.current, 'offcuts.read'));
    const current = () => generation === listGeneration.current && inScope();
    setState('loading'); setItems([]); setError('');
    session.request(`${base}?${query}`).then(data => {
      if (!current()) return;
      if (!Array.isArray(data?.items)) throw new Error();
      setItems(data.items);
      setProducts(old => { const map = new Map(old.map(p => [p.id, p])); for (const item of data.items as Offcut[]) map.set(item.product.id, item.product); return [...map.values()]; });
      setState('ready');
    }).catch(e => { if (!current()) return; if (isCompanyGone(e)) { onGone(e); return; } setError(errorMessage(e)); setState(e instanceof ApiError && e.status === 403 ? 'denied' : 'error'); });
    return () => { if (generation === listGeneration.current) listGeneration.current++; };
  }, [base, query, readable, revision, onGone, context]);
  function submit(e: React.FormEvent) {
    e.preventDefault();
    try { const next = offcutQuery(form); listGeneration.current++; setError(''); if (next === query) setRevision(v => v + 1); else setQuery(next); }
    catch (err) { setError(err instanceof Error ? err.message : 'Revisa los filtros.'); }
  }
  async function discard(item: Offcut) {
    if (lock.current) return;
    const current = captureOffcutAction(context, session, () => mounted.current && canOffcut(accessRef.current, 'offcuts.manage', item.material));
    if (!current()) return;
    lock.current = true;
    const pending = confirmOffcutAction(current, () => window.confirm(`¿Descartar el retal de ${item.product.name}?`), () => session.requestOnce(`${base}/${encodeURIComponent(item.id)}/discard`, { method: 'POST', body: '{}' }));
    if (!pending) { lock.current = false; return; }
    setBusy(true); setError('');
    try {
      await pending;
      if (current()) { listGeneration.current++; setRevision(v => v + 1); }
    } catch (e) {
      if (!current()) return;
      if (e instanceof ApiError && e.status === 401) { try { await session.recoverSession(); if (current()) setError('Sesión renovada. Actualiza antes de intentar de nuevo.'); } catch {} }
      else setError(e instanceof ApiError && e.status === 404 ? 'El retal ya no está disponible. Actualiza la lista.' : errorMessage(e));
    } finally { lock.current = false; if (current()) setBusy(false); }
  }
  if (!readable) return <section className="card"><h1>Retales</h1><p role="alert">No tienes acceso a esta sección.</p></section>;
  return <><div className="page-heading"><div><h1>Retales</h1><p className="muted">Consulta retales disponibles para tu empresa.</p></div></div>
    <form className="card form-grid" onSubmit={submit}>
      <label>Material<select value={form.material} onChange={e => setForm({ ...form, material: e.target.value as Filters['material'], length: '', width: '', height: '' })}><option value="">Todos</option><option value="VIDRIO">Vidrio</option><option value="ALUMINIO">Aluminio</option></select></label>
      <label>Estado<select value={form.status} onChange={e => setForm({ ...form, status: e.target.value as Filters['status'] })}><option value="DISPONIBLE">Disponibles</option><option value="DESCARTADO">Descartados</option></select></label>
      <label>Producto<select value={form.productId} onChange={e => setForm({ ...form, productId: e.target.value })}><option value="">Todos</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} · {p.code}</option>)}</select><small>Productos encontrados en la lista.</small></label>
      <label>Color<input value={form.color} onChange={e => setForm({ ...form, color: e.target.value })}/></label>
      <label>Espesor (mm)<input inputMode="decimal" value={form.thickness} onChange={e => setForm({ ...form, thickness: e.target.value })}/></label>
      {form.material === 'ALUMINIO' && <label>Necesito largo (cm)<input inputMode="decimal" value={form.length} onChange={e => setForm({ ...form, length: e.target.value })}/></label>}
      {form.material === 'VIDRIO' && <><label>Necesito ancho (cm)<input inputMode="decimal" value={form.width} onChange={e => setForm({ ...form, width: e.target.value })}/></label><label>Necesito alto (cm)<input inputMode="decimal" value={form.height} onChange={e => setForm({ ...form, height: e.target.value })}/></label></>}
      <button type="submit">Buscar</button><button type="button" className="secondary" onClick={() => { listGeneration.current++; setForm(emptyFilters); setQuery(offcutQuery(emptyFilters)); setRevision(v => v + 1); }}>Limpiar filtros</button>
    </form>
    {error && <p className="error" role="alert">{error}</p>}
    {state === 'loading' ? <p role="status">Cargando retales…</p> : state === 'denied' ? <p>Elige otro material para buscar.</p> : state === 'error' ? <button onClick={() => { listGeneration.current++; setRevision(v => v + 1); }}>Reintentar</button> : items.length === 0 ? <section className="card"><p>No hay retales para estos filtros.</p></section> : <div>{items.map(item => <section className="card" key={item.id}>
      <h2>{item.product.name}</h2><p>{item.material === 'VIDRIO' ? 'Vidrio' : 'Aluminio'} · {item.status === 'DISPONIBLE' ? 'Disponible' : 'Descartado'}</p>
      <p>{item.material === 'ALUMINIO' && item.lengthMm !== null ? `${sizeCm(item.lengthMm)} cm` : item.widthMm !== null && item.heightMm !== null ? `${sizeCm(item.widthMm)} × ${sizeCm(item.heightMm)} cm` : 'Medidas no disponibles'}</p>
      <p>{item.product.color && `Color: ${item.product.color} · `}{item.product.thicknessMm && `Espesor: ${new Intl.NumberFormat('es-EC', { maximumFractionDigits: 3 }).format(Number(item.product.thicknessMm))} mm · `}Ubicación: {item.location || 'No indicada'}</p>
      {item.source && <p>Pedido #{item.source.orderNumber}</p>}
      {item.status === 'DISPONIBLE' && canOffcut(access, 'offcuts.manage', item.material) && <button type="button" className="secondary" disabled={busy} onClick={() => discard(item)}>{busy ? 'Procesando…' : 'Descartar retal'}</button>}
    </section>)}</div>}
  </>;
}
