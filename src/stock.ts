import type { Access } from './api';
export type Stock = { productId:string; code:string; name:string; category:string; area:string; stockUnit:string; quantity:string; minimum:string; minimumSource:string; status:string; needsReview:boolean; counted:boolean };
export type Movement = { id:string; kind:string; quantity:string; balanceAfter:string; countedQuantity:string|null; note:string|null; order:{number:number}|null; createdBy:string; createdAt:string };
export const canStock = (a:Access, permission:string, area?:string) => !!a.owner || a.permissions.includes(permission) || !!a.areas?.some(x => (!area || x.systemKey === area) && x.permissions.includes(permission));
export function decimalStock(value:string, positive = false): string | null { const s = value.trim().replace(',', '.'); if (!/^\d+(?:\.\d{1,4})?$/.test(s) || (positive && Number(s) <= 0)) return null; return s; }
export const quantity = (value:string) => new Intl.NumberFormat('es-EC', {maximumFractionDigits:4}).format(Number(value));
export const unit = (value:string) => ({ PLANCHA:'planchas', PIEZA:'piezas', UNIDAD:'unidades', METRO:'m', METRO_CUADRADO:'m²', KILOGRAMO:'kg', LITRO:'L' } as Record<string,string>)[value] || value;
export const status = (s:Stock) => !s.counted ? 'Sin conteo inicial' : ({OK:'OK', POR_AGOTARSE:'Por agotarse', AGOTADO:'Agotado'} as Record<string,string>)[s.status] || s.status;
export function historyCurrent(expectedProduct:string, expectedGeneration:number, read:()=>{productId:string|undefined; generation:number; scopeValid:boolean}):boolean {
  const now=read(); return now.scopeValid && now.productId===expectedProduct && now.generation===expectedGeneration;
}
