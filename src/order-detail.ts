export const detailPath = (company: string, order: string) => `/companies/${encodeURIComponent(company)}/reports/orders/${encodeURIComponent(order)}`;
export const formatCm = (mm: number) => `${new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 }).format(mm / 10)} cm`;
export const formatSize = (width: number, height: number) => `${new Intl.NumberFormat('es-EC', { maximumFractionDigits: 1 }).format(width / 10)} × ${formatCm(height)}`;
export const detailErrorKind = (status: number) => status === 403 ? 'denied' : status === 404 ? 'missing' : status === 503 ? 'company-unavailable' : 'error';

/** Ignore all outcomes after the selection, company, permission or view changes. */
export function loadDetail<T>(request: (path: string) => Promise<T>, company: string, order: string, success: (value: T) => void, failure: (error: unknown) => void) {
  let active = true;
  request(detailPath(company, order)).then(value => { if (active) success(value); }, error => { if (active) failure(error); });
  return () => { active = false; };
}
