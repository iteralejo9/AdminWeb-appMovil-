import { test } from 'node:test';
import { strict as assert } from 'node:assert';
import { pendingKey, readPending, savePending, clearPending } from '../src/stock-pending.ts';

function storage() {
  const data = new Map<string,string>();
  return { getItem:(key:string)=>data.get(key) ?? null, setItem:(key:string,value:string)=>{data.set(key,value);}, removeItem:(key:string)=>{data.delete(key);} };
}
const operation = { productId:'producto', area:'VIDRIO', kind:'entries' as const, body:{requestId:'uuid',quantity:'0.5'} };
test('pendiente durable y aislado por empresa y membresía; reintento conserva cuerpo', () => {
  const disk=storage(), a=pendingKey('empresa-a','usuario-a'), b=pendingKey('empresa-b','usuario-a'), c=pendingKey('empresa-a','usuario-b');
  savePending(disk,a,operation);
  assert.deepEqual(readPending(disk,a),operation);
  assert.equal(readPending(disk,b),null); assert.equal(readPending(disk,c),null);
  assert.throws(()=>savePending(disk,a,{...operation,body:{requestId:'otro'}}));
  assert.throws(()=>clearPending(disk,a,{...operation,body:{requestId:'otro'}}));
  assert.deepEqual(readPending(disk,a),operation);
  clearPending(disk,a,operation); assert.equal(readPending(disk,a),null);
  assert.throws(()=>pendingKey('empresa-a'));
});
test('fallos de almacenamiento y registros corruptos no autorizan operación', () => {
  const disk=storage(), key=pendingKey('a','u'); disk.setItem(key,'{');
  assert.throws(()=>readPending(disk,key)); assert.throws(()=>savePending(disk,key,operation));
  assert.throws(()=>savePending({ ...disk, setItem:()=>{throw Error('sin espacio');} },'nuevo',operation));
  assert.throws(()=>savePending({ ...disk, setItem:()=>{} },'nuevo',operation));
});
