import client from '../../config/client.json';

export interface BrandConfig {
  companyId: string;
  appName: string;
  companyName: string;
  tagline: string;
  logo: string;
  favicon: string;
  color: string;
  theme: 'light' | 'dark';
  accent: string;
  storagePrefix: string;
  copyright: string;
  supportEmail: string;
  address: string;
  receipt: string;
  domain: string;
  webhookDefaultSecret: string;
}

const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};

export const brand: BrandConfig = {
  companyId: (env.VITE_COMPANY_ID || client.companyId || 'master').trim(),
  appName: (env.VITE_APP_NAME || client.appName || 'Enterprise WMS').trim(),
  companyName: (env.VITE_COMPANY_NAME || client.companyName || 'Warehouse Operations').trim(),
  tagline: (env.VITE_APP_TAGLINE || client.tagline || 'WAREHOUSE OPERATION').trim(),
  logo: (env.VITE_APP_LOGO || client.logo || '/brand.svg').trim(),
  favicon: (env.VITE_APP_FAVICON || client.favicon || client.logo || '/brand.svg').trim(),
  color: (env.VITE_APP_COLOR || client.color || '#2f6feb').trim(),
  theme: (env.VITE_APP_THEME || client.theme) === 'dark' ? 'dark' : 'light',
  accent: (env.VITE_APP_ACCENT || client.accent || 'blue').trim(),
  storagePrefix: (env.VITE_STORAGE_PREFIX || client.storagePrefix || 'wms').trim(),
  copyright: (env.VITE_APP_COPYRIGHT || client.copyright || `${client.appName || 'Enterprise WMS'}. All rights reserved.`).trim(),
  supportEmail: (env.VITE_SUPPORT_EMAIL || client.supportEmail || '').trim(),
  address: (env.VITE_COMPANY_ADDRESS || client.address || '').trim(),
  receipt: `Resi_${(env.VITE_COMPANY_ID || client.companyId || 'master').trim()}`,
  domain: (env.VITE_APP_DOMAIN || client.domain || 'localhost').trim(),
  webhookDefaultSecret: (env.VITE_WEBHOOK_SECRET || '').trim(),
};

export function applyDocumentBranding(): void {
  if (typeof document === 'undefined') return;
  document.title = brand.appName;
  const setMeta = (selector: string, content: string) => {
    const el = document.querySelector<HTMLMetaElement>(selector);
    if (el) el.content = content;
  };
  setMeta('meta[property="og:title"]', brand.appName);
  setMeta('meta[name="description"]', `${brand.appName} (${brand.companyName}) — pengelolaan stok, penerimaan, pengiriman, audit, dan mutasi gudang secara real-time.`);
  const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
  if (icon && brand.favicon) icon.href = brand.favicon;
  const apple = document.querySelector<HTMLLinkElement>('link[rel="apple-touch-icon"]');
  if (apple && brand.favicon) apple.href = brand.favicon;
  if (brand.color) {
    document.documentElement.style.setProperty('--brand-primary', brand.color);
  }
}
