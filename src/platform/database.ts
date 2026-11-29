import client from '../../config/client.json';

export type DatabaseProviderId =
  | 'supabase'
  | 'postgres'
  | 'neon'
  | 'mysql'
  | 'vps_postgres'
  | 'custom_api';

export interface AuthSession {
  accessToken: string;
  userId: string;
  email: string;
}

export interface AuthProvider {
  signInWithPassword(email: string, password: string): Promise<{ session: AuthSession | null; error: Error | null }>;
  signOut(): Promise<{ error: Error | null }>;
  getSession(): Promise<{ session: AuthSession | null; error: Error | null }>;
  updatePassword(newPassword: string): Promise<{ error: Error | null }>;
}

export interface DocumentRecord<T = Record<string, unknown>> {
  id: string;
  branchId: string;
  collectionName: string;
  payload: T;
  revision?: number;
}

export interface DocumentRepository {
  list<T = Record<string, unknown>>(branchId: string, collectionName: string): Promise<DocumentRecord<T>[]>;
  get<T = Record<string, unknown>>(branchId: string, collectionName: string, id: string): Promise<DocumentRecord<T> | null>;
  upsert<T = Record<string, unknown>>(record: DocumentRecord<T>): Promise<void>;
  remove(branchId: string, collectionName: string, id: string): Promise<void>;
}

export interface RpcGateway {
  call<T = unknown>(fnName: string, params?: Record<string, unknown>): Promise<{ data: T | null; error: Error | null }>;
}

export interface WmsDatabaseAdapter {
  readonly provider: DatabaseProviderId;
  readonly isConfigured: boolean;
  readonly supportsRealtime: boolean;
  readonly auth: AuthProvider;
  readonly documents: DocumentRepository;
  readonly rpc: RpcGateway;
}

const env = (typeof import.meta !== 'undefined' && (import.meta as any).env) || {};

export function getActiveDatabaseProvider(): DatabaseProviderId {
  const raw = String(env.VITE_DB_PROVIDER || client.provider || 'supabase').trim().toLowerCase();
  const valid: DatabaseProviderId[] = ['supabase', 'postgres', 'neon', 'mysql', 'vps_postgres', 'custom_api'];
  return valid.includes(raw as DatabaseProviderId) ? (raw as DatabaseProviderId) : 'supabase';
}
