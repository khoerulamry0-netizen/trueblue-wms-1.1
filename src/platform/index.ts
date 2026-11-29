import { getActiveDatabaseProvider, type WmsDatabaseAdapter } from './database';
import { supabaseAdapter } from './adapters/supabaseAdapter';
import { createRestApiAdapter } from './adapters/restApiAdapter';

const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};

let cachedAdapter: WmsDatabaseAdapter | null = null;

export function getDatabaseAdapter(): WmsDatabaseAdapter {
  if (cachedAdapter) return cachedAdapter;
  const provider = getActiveDatabaseProvider();
  if (provider === 'supabase') {
    cachedAdapter = supabaseAdapter;
    return cachedAdapter;
  }
  const apiBase = String(env.VITE_API_BASE_URL || '').trim();
  cachedAdapter = createRestApiAdapter(apiBase, provider);
  return cachedAdapter;
}

export * from './brand';
export * from './modules';
export * from './license';
export * from './database';
