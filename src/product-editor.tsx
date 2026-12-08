import React, { useRef, useState } from 'react';
import { session, type Product } from './api';
import { ApiError } from './session';
import { productForm, productPatch, type ProductForm } from './product-edit.ts';

export function ProductEditor({ company, product, canCost, close, updated }: { company: string; product: Product; canCost: boolean; close: () => void; updated: () => void }) {
  const key = `vidrialum_product_uncertain:${company}:${product.id}`;
  const [current, setCurrent] = useState(product);
  const [form, setForm] = useState(() => productForm(product));
  const [uncertain, setUncertain] = useState(() => sessionStorage.getItem(key) === '1');
  const [busy, setBusy] = useState(false);
  const lock = useRef(false);
  const [message, setMessage] = useState('');
  const path = `/companies/${encodeURIComponent(company)}/products/${encodeURIComponent(product.id)}`;
  const set = (field: keyof ProductForm, value: string) => setForm(f => ({ ...f, [field]: value }));
  async function consult() {
    if (lock.current) return; lock.current = true; setBusy(true); setMessage('');
    try {
      const value: Product = await session.request(path);
      if (!value || value.id !== product.id) throw new Error();
      // Do not retain a cost value unless both the permission and response allow it.
      const { costPrice, ...rest } = value;
      const safe = canCost && Object.hasOwn(value, 'costPrice') ? { ...rest, costPrice } : rest;
      setCurrent(safe); setForm(productForm(safe)); sessionStorage.removeItem(key); setUncertain(false);
      setMessage('Producto consultado. Revisa sus datos antes de guardar cambios.'); updated();
    } catch (err) {
      setMessage(err instanceof ApiError && err.status === 404 ? 'Este producto ya no está disponible.' : err instanceof ApiError && err.status === 403 ? 'No tienes permiso para consultar este producto.' : 'No se pudo consultar el producto. Inténtalo de nuevo.');
    } finally { lock.current = false; setBusy(false); }
  }
  async function save(e: React.FormEvent) {
    e.preventDefault(); if (lock.current || uncertain || sessionStorage.getItem(key) === '1') return;
    let patch: ReturnType<typeof productPatch>;
    try { patch = productPatch(current, form, canCost); if (!Object.keys(patch).length) { setMessage('No hay cambios para guardar.'); return; } }
    catch (err) { setMessage(err instanceof Error ? err.message : 'Revisa los datos del producto.'); return; }
    lock.current = true; setBusy(true); setMessage('');
    // Persist before sending so navigation or a reload cannot enable accidental replay.
    sessionStorage.setItem(key, '1'); setUncertain(true);
    try {
      await session.requestOnce(path, { method: 'PATCH', body: JSON.stringify(patch) });
      sessionStorage.removeItem(key); setUncertain(false); updated(); close();
    } catch (err) {
      if (err instanceof ApiError && [400, 401, 403, 404].includes(err.status)) {
        sessionStorage.removeItem(key); setUncertain(false);
        if (err.status === 401) { try { await session.recoverSession(); setMessage('Tu sesión se renovó. Revisa y vuelve a guardar.'); } catch {} }
        else setMessage(err.status === 403 ? 'No tienes permiso para editar productos.' : err.status === 404 ? 'Este producto ya no está disponible.' : 'Revisa los datos del producto.');
      } else setMessage('No se pudo confirmar el resultado. Consulta el producto antes de volver a guardar.');
    } finally { lock.current = false; setBusy(false); }
  }
  const fieldError = (field: keyof ProductForm) => {
    try { productPatch(current, { ...productForm(current), [field]: form[field] }, canCost); return ''; }
    catch (err) { return err instanceof Error ? err.message : 'Revisa este campo.'; }
  };
  let invalid = false;
  try { productPatch(current, form, canCost); } catch { invalid = true; }
  const input = (field: keyof ProductForm, label: string, required = false) => {
    const error = fieldError(field);
    return <label>{label}<input required={required} value={form[field]} onChange={e => set(field, e.target.value)} aria-invalid={!!error} aria-describedby={error ? `product-${field}-error` : undefined} />{error && <small className="error" id={`product-${field}-error`}>{error}</small>}</label>;
  };
  return <form className="card form-grid" onSubmit={save} noValidate>
    <h2>Editar producto</h2><p>{current.code} · {current.name}</p>
    {message && <p role="alert">{message}</p>}
    {uncertain && <><p role="alert">El resultado del último guardado es incierto. Consulta el producto antes de guardar.</p><button type="button" disabled={busy} onClick={consult}>Consultar producto</button></>}
    {input('name', 'Nombre', true)}{input('salePrice', `Precio de venta por ${current.unit === 'METER' ? 'metro' : current.unit === 'SQUARE_METER' ? 'm²' : current.unit === 'UNIT' ? 'unidad' : current.unit}`, true)}
    {current.category === 'GLASS' && input('sheetPrice', 'Precio de plancha completa (opcional)')}
    {canCost && Object.hasOwn(current, 'costPrice') && input('costPrice', 'Costo (opcional)')}
    {input('color', 'Color')}{input('finish', 'Acabado')}{input('profileType', 'Tipo de perfil')}
    {input('thickness', 'Espesor (mm)')}{input('width', 'Ancho (cm)')}{input('height', 'Alto (cm)')}{input('length', 'Largo (cm)')}
    {current.category === 'ALUMINUM' && <label>Forma de cobro<select value={form.aluminumChargeMode} onChange={e => set('aluminumChargeMode', e.target.value)}><option value="">Sin definir</option>{current.unit === 'METER' && <option value="POR_METRO">Por metro</option>}{['METER', 'UNIT'].includes(current.unit) && <><option value="BARRA_COMPLETA">Barra completa</option><option value="POR_PIEZA">Por pieza o media pieza</option></>}</select></label>}
    <label>Estado<select value={form.status} onChange={e => set('status', e.target.value)}><option value="ACTIVE">Activo</option><option value="INACTIVE">Inactivo</option></select></label>
    <div><button disabled={busy || uncertain || invalid}>{busy ? 'Guardando…' : 'Guardar cambios'}</button> <button type="button" className="secondary" disabled={busy} onClick={close}>Cancelar</button></div>
  </form>;
}
