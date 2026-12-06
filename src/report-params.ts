/** Builds report query strings with the same limits as docs/CONTRATO_REPORTES.md, so the backend never answers 400. */
export type Section = 'summary' | 'sales' | 'orders' | 'receivables';
export type Filters = { date: string; from: string; to: string; customer: string; operational: string; payment: string };

export const MAX_RANGE_DAYS = 366;
const DAY_MS = 86_400_000;
const isDate = (v: string) => /^\d{4}-\d{2}-\d{2}$/.test(v) && new Date(`${v}T00:00:00Z`).toISOString().slice(0, 10) === v;
// Same character set the backend accepts for "cliente": no LIKE wildcards.
const CUSTOMER = /^[\p{L}\p{N} .,'+()-]+$/u;

export function buildReportQuery(section: Section, f: Filters): { query: string } | { error: string } {
  const p = new URLSearchParams();
  if (section === 'summary') {
    if (f.date && !isDate(f.date)) return { error: 'Elige una fecha válida.' };
    if (f.date) p.set('fecha', f.date);
    return { query: p.toString() };
  }
  if (section === 'sales' || section === 'orders') {
    if (section === 'sales' && (!f.from || !f.to)) return { error: 'Elige las fechas desde y hasta.' };
    if ((f.from && !isDate(f.from)) || (f.to && !isDate(f.to))) return { error: 'Elige fechas válidas.' };
    if (f.from && f.to) {
      if (f.from > f.to) return { error: 'La fecha "desde" debe ser anterior a "hasta".' };
      if ((Date.parse(f.to) - Date.parse(f.from)) / DAY_MS + 1 > MAX_RANGE_DAYS) return { error: `El rango puede tener hasta ${MAX_RANGE_DAYS} días.` };
    }
    if (f.from) p.set('desde', f.from);
    if (f.to) p.set('hasta', f.to);
  }
  if (section === 'orders') {
    const customer = f.customer.trim();
    if (customer.length === 1) return { error: 'Escribe al menos dos caracteres para buscar.' };
    if (customer && !CUSTOMER.test(customer)) return { error: 'Usa sólo letras, números y signos básicos.' };
    if (customer) p.set('cliente', customer);
    if (f.operational) p.set('estadoOperativo', f.operational);
    if (f.payment) p.set('estadoPago', f.payment);
  }
  return { query: p.toString() };
}

/** "2026-12-05" → "05/12/2026" without time zone conversion (dates are already local to Guayaquil). */
export function formatDate(value: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  return m ? `${m[3]}/${m[2]}/${m[1]}` : value;
}
