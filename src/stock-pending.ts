export type Pending = { productId:string; area:string; kind:'entries'|'adjustments'; body:Record<string,string> };
type Store = Pick<Storage, 'getItem'|'setItem'|'removeItem'>;
export function pendingKey(company:string, membership?:string):string {
  if (!company || !membership) throw new Error('No se pudo verificar la identidad de la membresía.');
  return `stock-pending:${encodeURIComponent(company)}:${encodeURIComponent(membership)}`;
}
export function readPending(store:Store, key:string):Pending|null {
  const raw = store.getItem(key);
  if (!raw) return null;
  const p = JSON.parse(raw) as Pending;
  if (!p || typeof p.productId !== 'string' || !p.productId || typeof p.area !== 'string' || !p.area || !['entries','adjustments'].includes(p.kind) || !p.body || typeof p.body.requestId !== 'string' || !p.body.requestId) throw new Error('Operación pendiente ilegible.');
  return p;
}
export function savePending(store:Store, key:string, p:Pending):void {
  if (readPending(store,key)) throw new Error('Ya existe una operación pendiente.');
  const value=JSON.stringify(p); store.setItem(key,value);
  if (store.getItem(key)!==value) throw new Error('No se pudo confirmar el almacenamiento.');
}
export function clearPending(store:Store, key:string, p:Pending):void {
  const saved=readPending(store,key);
  if (!saved || saved.body.requestId!==p.body.requestId) throw new Error('La operación pendiente cambió.');
  store.removeItem(key);
  if (store.getItem(key)!==null) throw new Error('No se pudo confirmar la limpieza.');
}
