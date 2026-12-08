import { Session } from './session';
import { claimTab, type TabChannel } from './tabs.ts';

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
export const COMPANY_KEY = 'vidrialum_company';
export const EMAIL_KEY = 'vidrialum_email';
/** Must finish before restoring the session: a duplicated tab drops its copied session first. */
export const tabReady = claimTab(sessionStorage, typeof BroadcastChannel === 'undefined' ? null : new BroadcastChannel('vidrialum_tabs') as unknown as TabChannel, [key, COMPANY_KEY, EMAIL_KEY]);
export const session = new Session(base, {
  get: async () => sessionStorage.getItem(key),
  set: async value => { if (value) sessionStorage.setItem(key, value); else sessionStorage.removeItem(key); },
  clear: async () => sessionStorage.removeItem(key),
});
export type Company = { id: string; name: string };
export type Access = { companyId: string; membershipId?: string; owner?: boolean; permissions: string[]; areas?: { systemKey: string; permissions: string[] }[] };
export type Product = { id: string; code: string; name: string; category: string; unit: string; salePrice: string; sheetPrice?: string | null; currency: string; costPrice?: string | null; status: 'ACTIVE' | 'INACTIVE'; color: string | null; finish: string | null; profileType: string | null; thicknessMm: string | null; widthMm: number | null; heightMm: number | null; lengthMm: number | null; aluminumChargeMode: 'POR_METRO' | 'BARRA_COMPLETA' | 'POR_PIEZA' | null };
export type Member = { id: string; status: string; user: { name: string; status: string } };
