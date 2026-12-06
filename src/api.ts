import { Session } from './session';

function baseUrl(): string {
  try {
    const url = new URL(import.meta.env.VITE_API_URL || '');
    if (url.username || url.password || url.search || url.hash || (url.protocol !== 'https:' && !(import.meta.env.DEV && url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)))) return '';
    return url.toString().replace(/\/$/, '');
  } catch { return ''; }
}
const base = baseUrl();
export const configured = !!base;
const key = 'vidrialum_web_refresh';
export const session = new Session(base, {
  get: async () => sessionStorage.getItem(key),
  set: async value => { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); },
  clear: async () => sessionStorage.removeItem(key),
});
export type Company = { id: string; name: string };
export type Access = { companyId: string; permissions: string[] };
export type Product = { id: string; code: string; name: string; category: string; unit: string; salePrice: string; currency: string; costPrice?: string | null };
export type Member = { id: string; status: string; user: { name: string; status: string } };
