import type { AuthSession, DatabaseProviderId, DocumentRecord, WmsDatabaseAdapter } from '../database';

const TOKEN_STORAGE_KEY = 'wms_api_access_token';

/**
 * Provider-agnostic HTTP/REST adapter for self-hosted PostgreSQL, Neon,
 * Railway, VPS, or MySQL backends exposed through the Express API server.
 */
export function createRestApiAdapter(
  baseUrl: string,
  provider: DatabaseProviderId = 'postgres'
): WmsDatabaseAdapter {
  const cleanBase = baseUrl.replace(/\/+$/, '');

  const getToken = () => (typeof localStorage !== 'undefined' ? localStorage.getItem(TOKEN_STORAGE_KEY) : null);

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const token = getToken();
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      ...(init.headers as Record<string, string> | undefined),
    };
    if (token) headers.Authorization = `Bearer ${token}`;

    const res = await fetch(`${cleanBase}${path}`, { ...init, headers });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      throw new Error(body?.error || `HTTP ${res.status} on ${path}`);
    }
    return body as T;
  }

  return {
    provider,
    isConfigured: Boolean(cleanBase),
    supportsRealtime: false,
    auth: {
      async signInWithPassword(email, password) {
        try {
          const data = await request<{ session: AuthSession }>('/api/v1/auth/login', {
            method: 'POST',
            body: JSON.stringify({ email, password }),
          });
          if (data.session?.accessToken && typeof localStorage !== 'undefined') {
            localStorage.setItem(TOKEN_STORAGE_KEY, data.session.accessToken);
          }
          return { session: data.session, error: null };
        } catch (err) {
          return { session: null, error: err instanceof Error ? err : new Error('Login gagal.') };
        }
      },
      async signOut() {
        try {
          if (typeof localStorage !== 'undefined') localStorage.removeItem(TOKEN_STORAGE_KEY);
          await request('/api/v1/auth/logout', { method: 'POST' }).catch(() => {});
          return { error: null };
        } catch (err) {
          return { error: err instanceof Error ? err : new Error('Logout gagal.') };
        }
      },
      async getSession() {
        if (!getToken()) return { session: null, error: null };
        try {
          const data = await request<{ session: AuthSession | null }>('/api/v1/auth/session');
          return { session: data.session, error: null };
        } catch (err) {
          return { session: null, error: err instanceof Error ? err : new Error('Sesi tidak valid.') };
        }
      },
      async updatePassword(newPassword) {
        try {
          await request('/api/v1/auth/password', {
            method: 'POST',
            body: JSON.stringify({ password: newPassword }),
          });
          return { error: null };
        } catch (err) {
          return { error: err instanceof Error ? err : new Error('Gagal memperbarui password.') };
        }
      },
    },
    documents: {
      async list<T = Record<string, unknown>>(branchId: string, collectionName: string) {
        return request<DocumentRecord<T>[]>(
          `/api/v1/documents/${encodeURIComponent(branchId)}/${encodeURIComponent(collectionName)}`
        );
      },
      async get<T = Record<string, unknown>>(branchId: string, collectionName: string, id: string) {
        return request<DocumentRecord<T> | null>(
          `/api/v1/documents/${encodeURIComponent(branchId)}/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`
        );
      },
      async upsert(record) {
        await request(
          `/api/v1/documents/${encodeURIComponent(record.branchId)}/${encodeURIComponent(record.collectionName)}/${encodeURIComponent(record.id)}`,
          { method: 'PUT', body: JSON.stringify(record) }
        );
      },
      async remove(branchId, collectionName, id) {
        await request(
          `/api/v1/documents/${encodeURIComponent(branchId)}/${encodeURIComponent(collectionName)}/${encodeURIComponent(id)}`,
          { method: 'DELETE' }
        );
      },
    },
    rpc: {
      async call<T = unknown>(fnName: string, params: Record<string, unknown> = {}) {
        try {
          const data = await request<T>(`/api/v1/rpc/${encodeURIComponent(fnName)}`, {
            method: 'POST',
            body: JSON.stringify(params),
          });
          return { data, error: null };
        } catch (err) {
          return { data: null, error: err instanceof Error ? err : new Error(`RPC ${fnName} gagal.`) };
        }
      },
    },
  };
}
