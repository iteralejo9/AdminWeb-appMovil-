import type { Product } from './api.ts';
import { validPrice, validSheetPrice } from './validation.ts';

export type ProductForm = Record<'name' | 'salePrice' | 'sheetPrice' | 'costPrice' | 'color' | 'finish' | 'profileType' | 'thickness' | 'width' | 'height' | 'length' | 'status' | 'aluminumChargeMode', string>;

// Decimal shifts use strings, not floating-point arithmetic.
function shift(value: string, places: number): string {
  const [whole, fraction = ''] = value.split('.');
  const digits = (whole + fraction.padEnd(places, '0').slice(0, places)).replace(/^0+(?=\d)/, '');
  const remaining = fraction.slice(places).replace(/0+$/, '');
  return digits + (remaining ? '.' + remaining : '');
}
function mmToCm(value: string | number | null): string {
  if (value == null) return '';
  const [whole, fraction = ''] = String(value).split('.');
  const decimal = (whole.slice(-1) + fraction).replace(/0+$/, '');
  return (whole.length > 1 ? whole.slice(0, -1) : '0') + (decimal ? '.' + decimal : '');
}
export function productForm(p: Product): ProductForm {
  return { name: p.name, salePrice: p.salePrice, sheetPrice: p.sheetPrice ?? '', costPrice: p.costPrice ?? '', color: p.color ?? '', finish: p.finish ?? '', profileType: p.profileType ?? '', thickness: p.thicknessMm ?? '', width: mmToCm(p.widthMm), height: mmToCm(p.heightMm), length: mmToCm(p.lengthMm), status: p.status, aluminumChargeMode: p.aluminumChargeMode ?? '' };
}
export function productPatch(p: Product, form: ProductForm, canCost: boolean): Record<string, string | number | null> {
  const original = productForm(p); const result: Record<string, string | number | null> = {};
  const text = ['name', 'color', 'finish', 'profileType'] as const;
  for (const key of text) {
    const value = form[key].trim();
    if ((key === 'name' && (!value || value.length > 160)) || (key !== 'name' && value.length > 80)) throw new Error('Revisa los datos del producto.');
    if (value !== original[key].trim()) result[key] = value || null;
  }
  if (p.category === 'GLASS') {
    const value = form.sheetPrice.trim().replace(',', '.');
    const canonical = (v: string) => v.includes('.') ? v.replace(/0+$/, '').replace(/\.$/, '') : v;
    const unchanged = canonical(value) === canonical(original.sheetPrice);
    if (!validSheetPrice(value)) throw new Error('Revisa el precio de plancha.');
    if (!unchanged) result.sheetPrice = value || null;
  }
  for (const key of ['salePrice', 'costPrice'] as const) {
    if (key === 'costPrice' && (!canCost || !Object.hasOwn(p, 'costPrice'))) continue;
    const value = form[key].trim().replace(',', '.');
    const canonical = (v: string) => v.includes('.') ? v.replace(/0+$/, '').replace(/\.$/, '') : v;
    const unchanged = canonical(value) === canonical(original[key]);
    // Preserve a previously stored zero when editing other fields, but never write a new zero.
    if (!validPrice(value, key === 'costPrice') && !(unchanged && /^(0)(\.0{1,4})?$/.test(value))) throw new Error('Escribe un monto mayor que cero, con hasta cuatro decimales.');
    if (!unchanged) result[key] = value || null;
  }
  const thickness = form.thickness.trim().replace(',', '.');
  if (thickness && (!/^\d+(?:\.\d{1,3})?$/.test(thickness) || !/[1-9]/.test(thickness))) throw new Error('Revisa el espesor en milímetros.');
  const thicknessMm = thickness ? shift(thickness, 0) : '';
  if (thicknessMm && !/^(?:0|[1-9]\d{0,6})(?:\.\d{1,3})?$/.test(thicknessMm)) throw new Error('Revisa el espesor en milímetros.');
  if (Number(thicknessMm || 0) !== Number(original.thickness || 0)) result.thicknessMm = thicknessMm || null;
  for (const [key, api, precision] of [['width','widthMm',1], ['height','heightMm',1], ['length','lengthMm',1]] as const) {
    const raw = form[key].trim().replace(',', '.');
    if (raw && (!new RegExp(`^\\d+(?:\\.\\d{1,${precision}})?$`).test(raw) || !/[1-9]/.test(raw))) throw new Error('Revisa las medidas en centímetros.');
    const mm = raw ? shift(raw, 1) : '';
    if (mm && (!Number.isSafeInteger(Number(mm)) || Number(mm) > 2147483647)) throw new Error('Revisa las medidas en centímetros.');
    const old = original[key] ? shift(original[key], 1) : '';
    if (Number(mm || 0) !== Number(old || 0)) result[api] = mm ? Number(mm) : null;
  }
  if (p.category === 'ALUMINUM' && result.lengthMm === null) throw new Error('El largo de barra es obligatorio.');
  if (p.category === 'ALUMINUM' && form.aluminumChargeMode !== original.aluminumChargeMode) {
    if (!['POR_METRO', 'BARRA_COMPLETA', 'POR_PIEZA'].includes(form.aluminumChargeMode) || (form.aluminumChargeMode === 'POR_METRO' && p.unit !== 'METER') || (form.aluminumChargeMode !== 'POR_METRO' && !['METER', 'UNIT'].includes(p.unit))) throw new Error('La forma de cobro no es compatible con la unidad.');
    result.aluminumChargeMode = form.aluminumChargeMode;
  }
  if (!['ACTIVE', 'INACTIVE'].includes(form.status)) throw new Error('Revisa el estado.');
  if (form.status !== original.status) result.status = form.status;
  return result;
}
