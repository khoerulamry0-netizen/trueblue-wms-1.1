/**
 * Server-side Database Abstraction Contract for hosting WMS against
 * Supabase, PostgreSQL, Neon, VPS PostgreSQL, or future MySQL backends.
 */
export type ServerDbEngine = 'supabase' | 'postgres' | 'neon' | 'mysql';

export interface SqlQueryResult<T = Record<string, unknown>> {
  rows: T[];
  rowCount: number;
}

export interface SqlTransaction {
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<SqlQueryResult<T>>;
  commit(): Promise<void>;
  rollback(): Promise<void>;
}

export interface ServerDatabaseAdapter {
  readonly engine: ServerDbEngine;
  readonly supportsAdvisoryLocks: boolean;
  readonly supportsRowLevelSecurity: boolean;
  healthCheck(): Promise<{ ok: boolean; engine: ServerDbEngine; detail?: string }>;
  query<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<SqlQueryResult<T>>;
  beginTransaction(): Promise<SqlTransaction>;
  close(): Promise<void>;
}

export const DATABASE_PROVIDER_CAPABILITIES: Record<
  ServerDbEngine,
  {
    status: 'verified' | 'adapter-ready' | 'planned';
    advisoryLocks: boolean;
    rls: boolean;
    jsonb: boolean;
    notes: string;
  }
> = {
  supabase: {
    status: 'verified',
    advisoryLocks: true,
    rls: true,
    jsonb: true,
    notes: 'Full support: Postgres + RLS + Auth + Realtime + PL/pgSQL RPCs + Edge Functions.',
  },
  postgres: {
    status: 'adapter-ready',
    advisoryLocks: true,
    rls: true,
    jsonb: true,
    notes: 'Compatible with existing PostgreSQL schema; requires Express JWT auth & pg pool instead of Supabase Auth/Edge Functions.',
  },
  neon: {
    status: 'adapter-ready',
    advisoryLocks: true,
    rls: true,
    jsonb: true,
    notes: 'Serverless PostgreSQL; use pooled connection string + SSL (?sslmode=require) via Express API.',
  },
  mysql: {
    status: 'planned',
    advisoryLocks: false,
    rls: false,
    jsonb: false,
    notes: 'Requires porting PL/pgSQL RPCs, RLS policies, and pg_advisory_xact_lock to Node.js service layer + MySQL JSON/GET_LOCK.',
  },
};
