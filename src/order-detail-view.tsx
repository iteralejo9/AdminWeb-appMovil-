import { useEffect, useState } from 'react';
import { session } from './api';
import { ApiError } from './session';
import { errorMessage, type OnCompanyGone } from './errors';
import { formatDate } from './report-params';
import { detailErrorKind, formatCm, formatSize, loadDetail } from './order-detail';

type Detail = {
  number: number; currency: string; customer: { name: string; phone: string | null }; notes: string | null;
  operationalStatus: string; financialStatus: string; total: string; paid: string; balance: string;
  createdAt: string; deliveredAt: string | null; createdBy: { name: string } | null; deliveredBy: { name: string } | null;
  lines: { id: string; name: string; code: string; quantity: string; widthMm: number | null; heightMm: number | null; unitPrice: string; lineTotal: string; glass?: { saleMode: string } | null; aluminum: null | { chargeMode?: string; cutsMm: number[]; offcutOwner: string; bars: { cutsMm: number[]; offcutMm: number; piece?: string; paidLengthMm?: number; customerOffcutMm?: number }[] } }[];
  workOrders: { id: string; area: string; status: string }[];
  payments: { id: string; amount: string; method: string; receiptNumber: string | null; paidAt: string }[];
};
const labels: Record<string, string> = { PENDIENTE: 'Pendiente', EN_PROCESO: 'En proceso', LISTO: 'Listo', ENTREGADO: 'Entregado', PARCIAL: 'Abono parcial', PAGADO: 'Pagado', VIDRIO: 'Vidrio', ALUMINIO: 'Aluminio', MOSTRADOR: 'Mostrador', EFECTIVO: 'Efectivo', TRANSFERENCIA: 'Transferencia', CLIENTE: 'Cliente', NEGOCIO: 'Negocio', CORTE_A_MEDIDA: 'Corte a medida', PLANCHA_COMPLETA: 'Plancha completa', MEDIA_PLANCHA: 'Media plancha' };
const label = (value: string) => labels[value] || 'No disponible';
const money = (value: string, currency: string) => new Intl.NumberFormat('es-EC', { style: 'currency', currency }).format(Number(value));
const unitMoney = (value: string, currency: string) => new Intl.NumberFormat('es-EC', { style: 'currency', currency, minimumFractionDigits: 4, maximumFractionDigits: 4 }).format(Number(value));
const instant = (value: string) => new Intl.DateTimeFormat('es-EC', { dateStyle: 'short', timeStyle: 'short', timeZone: 'America/Guayaquil' }).format(new Date(value));

export function OrderDetail({ company, order, allowed, deny, onGone, back }: { company: string; order: string; allowed: boolean; deny: () => void; onGone: OnCompanyGone; back: () => void }) {
  const [data, setData] = useState<Detail | null>(null);
  const [state, setState] = useState('loading');
  const [failure, setFailure] = useState('');
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    setData(null);
    if (!allowed) { setState('denied'); return; }
    setState('loading');
    return loadDetail<Detail>(path => session.request(path), company, order, value => { setData(value); setState('ready'); }, error => {
      const kind = detailErrorKind(error instanceof ApiError ? error.status : 0);
      if (kind === 'denied') { setData(null); setState('denied'); deny(); }
      else if (kind === 'missing') { setData(null); setState('missing'); }
      else if (kind === 'company-unavailable') onGone(error);
      else { setFailure(errorMessage(error)); setState('error'); }
    });
  }, [company, order, allowed, revision, deny, onGone]);
  return <><div className="page-heading"><div><p className="eyebrow">PANEL DE ADMINISTRACIÓN</p><h1>Detalle del pedido</h1></div><button className="secondary" onClick={back}>Volver a la lista</button></div>
    {!allowed || state === 'denied' ? <section className="card">No tienes acceso a los reportes.</section> : state === 'loading' ? <section className="card">Cargando pedido…</section> : state === 'missing' ? <section className="card" role="alert">El pedido no está disponible.</section> : state === 'error' ? <section className="card"><p className="error" role="alert">{failure}</p><button className="secondary" onClick={() => setRevision(v => v + 1)}>Reintentar</button></section> : data && <>
      <section className="card detail-section"><h2>Pedido #{data.number}</h2><p>Cliente: {data.customer.name}{data.customer.phone ? ` · ${data.customer.phone}` : ''}</p>{data.notes && <p>Notas: {data.notes}</p>}<p>Estado operativo: {label(data.operationalStatus)} · Pago: {data.financialStatus === 'PENDIENTE' ? 'Sin pagar' : label(data.financialStatus)}</p><p>Creado por: {data.createdBy?.name || 'No disponible'} · {instant(data.createdAt)}</p><p>Entregado por: {data.deliveredBy?.name || 'No disponible'}{data.deliveredAt ? ` · ${instant(data.deliveredAt)}` : ''}</p><p><strong>Total: {money(data.total, data.currency)} · Pagado: {money(data.paid, data.currency)} · Saldo: {money(data.balance, data.currency)}</strong></p></section>
      <section className="card detail-section"><h2>Partidas</h2>{data.lines.length ? data.lines.map(line => <div className="detail-item" key={line.id}><h3>{line.name} · {line.code}</h3><p>Cantidad: {line.quantity} · Precio: {unitMoney(line.unitPrice, data.currency)} · Total: {money(line.lineTotal, data.currency)}</p>{line.glass && <p>Vidrio: {label(line.glass.saleMode)}</p>}{line.widthMm != null && line.heightMm != null && <p>Medidas: {formatSize(line.widthMm, line.heightMm)}</p>}{line.aluminum && <><p>Cortes: {line.aluminum.cutsMm.map(formatCm).join(' · ')}</p>{line.aluminum.bars.map((bar, i) => <p key={i}>Barra {i + 1}: {bar.cutsMm.map(formatCm).join(' · ')} · Retal: {formatCm(bar.offcutMm)} · {label(line.aluminum!.offcutOwner)}</p>)}</>}</div>) : <p>No hay partidas.</p>}</section>
      <section className="card detail-section"><h2>Comandas</h2>{data.workOrders.length ? data.workOrders.map(w => <p key={w.id}>{label(w.area)} · {label(w.status)}</p>) : <p>No hay comandas.</p>}</section>
      <section className="card detail-section"><h2>Pagos</h2>{data.payments.length ? data.payments.map(p => <div className="detail-item" key={p.id}><p>{money(p.amount, data.currency)} · {label(p.method)} · {formatDate(p.paidAt)}</p><p>Comprobante: {p.receiptNumber || 'No registrado'}</p></div>) : <p>No hay pagos registrados.</p>}</section>
    </>}</>;
}
