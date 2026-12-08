import type { Access } from './api.ts';

export type Material = 'VIDRIO' | 'ALUMINIO';
export type Offcut = { id: string; material: Material; status: 'DISPONIBLE' | 'DESCARTADO'; product: { id: string; code: string; name: string; color: string | null; thicknessMm: string | null }; lengthMm: number | null; widthMm: number | null; heightMm: number | null; location: string | null; source: { orderNumber: number } | null; createdBy: string; createdAt: string };
export type Filters = { material: '' | Material; status: 'DISPONIBLE' | 'DESCARTADO'; productId: string; color: string; thickness: string; length: string; width: string; height: string };
export const emptyFilters: Filters = { material: '', status: 'DISPONIBLE', productId: '', color: '', thickness: '', length: '', width: '', height: '' };
export function canOffcut(access: Access, permission: string, material?: Material): boolean {
  return access.permissions.includes(permission) || !!access.areas?.some(a => (!material || a.systemKey === material) && a.permissions.includes(permission));
}
export function cmToMm(value: string): number | null {
  const text = value.trim().replace(',', '.');
  if (!/^\d+(?:\.\d)?$/.test(text)) return null;
  const n = Number(text) * 10;
  return Number.isSafeInteger(Math.round(n)) && n > 0 ? Math.round(n) : null;
}
export function offcutQuery(f: Filters): string {
  const q = new URLSearchParams();
  if (f.material) q.set('material', f.material);
  q.set('status', f.status);
  if (f.productId) q.set('productId', f.productId);
  if (f.color.trim()) q.set('color', f.color.trim());
  if (f.thickness.trim()) {
    const t = f.thickness.trim().replace(',', '.');
    if (!/^\d+(?:\.\d{1,3})?$/.test(t) || Number(t) <= 0) throw new Error('Revisa el espesor en milímetros.');
    q.set('thicknessMm', t);
  }
  if (f.length || f.width || f.height) {
    if (f.material === 'ALUMINIO' && f.length && !f.width && !f.height) {
      const n = cmToMm(f.length); if (n === null) throw new Error('Revisa el largo en centímetros.'); q.set('needLengthMm', String(n));
    } else if (f.material === 'VIDRIO' && f.width && f.height && !f.length) {
      const w = cmToMm(f.width), h = cmToMm(f.height); if (w === null || h === null) throw new Error('Revisa el ancho y el alto en centímetros.');
      q.set('needWidthMm', String(w)); q.set('needHeightMm', String(h));
    } else throw new Error('Elige un material y completa sus medidas.');
  }
  return q.toString();
}
const number = new Intl.NumberFormat('es-EC', { maximumFractionDigits: 3 });
export const sizeCm = (mm: number) => number.format(mm / 10);
