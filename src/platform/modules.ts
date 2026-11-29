import client from '../../config/client.json';

export type WmsModuleKey = keyof typeof client.modules;

const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};

function resolveModules(): Record<WmsModuleKey, boolean> {
  const base = { ...client.modules } as Record<WmsModuleKey, boolean>;
  const rawOverride = String(env.VITE_WMS_MODULES || '').trim();
  if (!rawOverride) return base;

  if (rawOverride.toLowerCase() === 'full') {
    (Object.keys(base) as WmsModuleKey[]).forEach((k) => { base[k] = true; });
    return base;
  }

  if (rawOverride.toLowerCase() === 'stock-monitoring') {
    (Object.keys(base) as WmsModuleKey[]).forEach((k) => { base[k] = false; });
    base.inventory = true;
    base.inbound = true;
    base.stockOpname = true;
    return base;
  }

  const enabledSet = new Set(
    rawOverride.split(',').map((s) => s.trim()).filter(Boolean)
  );
  (Object.keys(base) as WmsModuleKey[]).forEach((k) => {
    base[k] = enabledSet.has(k);
  });
  return base;
}

export const activeModules: Record<WmsModuleKey, boolean> = resolveModules();

const routeRequirements: Record<string, WmsModuleKey[]> = {
  inbound: ['inbound'],
  inventory: ['inventory'],
  catalog: ['inventory'],
  'warehouse-map': ['inventory'],
  'bulk-transfer': ['inventory'],
  'quick-outbound': ['inventory'],
  'b2b-input': ['outboundB2B'],
  'b2b-picking': ['outboundB2B', 'picking'],
  'b2b-packing': ['outboundB2B', 'packing'],
  'b2b-history': ['outboundB2B'],
  'online-input': ['outboundOnline'],
  'online-picking': ['outboundOnline', 'picking'],
  'online-sorting': ['outboundOnline', 'packing'],
  'online-packing': ['outboundOnline', 'packing'],
  'online-history': ['outboundOnline'],
  'picker-hub': ['picking'],
  'shipping-manifest': ['shipping'],
  return: ['returns'],
  'count-barang': ['stockOpname'],
  'daily-cycle-count': ['stockOpname'],
  'stock-opname-location': ['stockOpname'],
  reconciliation: ['erp', 'reconciliation'],
  analytics: ['reporting'],
  audit: ['reporting'],
  'marketplace-webhook': ['marketplace'],
};

export function isModuleEnabled(key: WmsModuleKey): boolean {
  return Boolean(activeModules[key]);
}

export function moduleEnabled(route: string): boolean {
  const required = routeRequirements[route];
  if (!required || required.length === 0) return true;
  return required.every((key) => Boolean(activeModules[key]));
}

export function getEnabledModules(): WmsModuleKey[] {
  return (Object.keys(activeModules) as WmsModuleKey[]).filter((k) => activeModules[k]);
}
