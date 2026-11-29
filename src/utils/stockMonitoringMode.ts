import client from '../../config/client.json';

const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};

export const stockMonitoringOnly =
  env.VITE_STOCK_MONITORING_ONLY === 'true'
    ? true
    : env.VITE_STOCK_MONITORING_ONLY === 'false'
      ? false
      : Boolean(client.stockMonitoringOnly);

export const isOperatorCountTab = (tab: string) => tab === 'count-barang' || tab === 'daily-cycle-count';

const stockMonitoringTabs = new Set([
  'dashboard', 'inventory', 'daily-cycle-count', 'count-barang', 'inbound', 'quick-outbound', 'catalog', 'users',
  'picker-hub', 'b2b-input', 'b2b-picking', 'b2b-packing', 'b2b-history',
  'online-input', 'online-picking', 'online-sorting', 'online-packing', 'online-history',
]);

export function isStockMonitoringTab(tab: string): boolean {
  return stockMonitoringTabs.has(tab);
}
