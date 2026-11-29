import { supabase, isSupabaseConfigured } from '../../supabase';
import type { AuthSession, DocumentRecord, WmsDatabaseAdapter } from '../database';

function mapSession(raw: any): AuthSession | null {
  if (!raw?.access_token || !raw?.user?.id) return null;
  return {
    accessToken: raw.access_token,
    userId: raw.user.id,
    email: raw.user.email || '',
  };
}

export const supabaseAdapter: WmsDatabaseAdapter = {
  provider: 'supabase',
  isConfigured: isSupabaseConfigured,
  supportsRealtime: true,
  auth: {
    async signInWithPassword(email, password) {
      if (!supabase) return { session: null, error: new Error('Supabase client is not configured.') };
      const { data, error } = await supabase.auth.signInWithPassword({ email, password });
      return { session: mapSession(data.session), error: error ? new Error(error.message) : null };
    },
    async signOut() {
      if (!supabase) return { error: null };
      const { error } = await supabase.auth.signOut();
      return { error: error ? new Error(error.message) : null };
    },
    async getSession() {
      if (!supabase) return { session: null, error: null };
      const { data, error } = await supabase.auth.getSession();
      return { session: mapSession(data.session), error: error ? new Error(error.message) : null };
    },
    async updatePassword(newPassword) {
      if (!supabase) return { error: new Error('Supabase client is not configured.') };
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      return { error: error ? new Error(error.message) : null };
    },
  },
  documents: {
    async list<T = Record<string, unknown>>(branchId: string, collectionName: string): Promise<DocumentRecord<T>[]> {
      if (!supabase) return [];
      const { data, error } = await supabase
        .from('wms_documents')
        .select('document_id, branch_id, collection_name, payload, revision')
        .eq('branch_id', branchId)
        .eq('collection_name', collectionName);
      if (error) throw new Error(error.message);
      return (data || []).map((row: any) => ({
        id: row.document_id,
        branchId: row.branch_id,
        collectionName: row.collection_name,
        payload: row.payload as T,
        revision: row.revision,
      }));
    },
    async get<T = Record<string, unknown>>(branchId: string, collectionName: string, id: string): Promise<DocumentRecord<T> | null> {
      if (!supabase) return null;
      const { data, error } = await supabase
        .from('wms_documents')
        .select('document_id, branch_id, collection_name, payload, revision')
        .eq('branch_id', branchId)
        .eq('collection_name', collectionName)
        .eq('document_id', id)
        .maybeSingle();
      if (error) throw new Error(error.message);
      if (!data) return null;
      return {
        id: data.document_id,
        branchId: data.branch_id,
        collectionName: data.collection_name,
        payload: data.payload as T,
        revision: data.revision,
      };
    },
    async upsert(record) {
      if (!supabase) throw new Error('Supabase client is not configured.');
      const { error } = await supabase.from('wms_documents').upsert({
        branch_id: record.branchId,
        collection_name: record.collectionName,
        document_id: record.id,
        payload: record.payload,
      });
      if (error) throw new Error(error.message);
    },
    async remove(branchId, collectionName, id) {
      if (!supabase) throw new Error('Supabase client is not configured.');
      const { error } = await supabase
        .from('wms_documents')
        .delete()
        .eq('branch_id', branchId)
        .eq('collection_name', collectionName)
        .eq('document_id', id);
      if (error) throw new Error(error.message);
    },
  },
  rpc: {
    async call<T = unknown>(fnName: string, params: Record<string, unknown> = {}) {
      if (!supabase) return { data: null, error: new Error('Supabase client is not configured.') };
      const { data, error } = await supabase.rpc(fnName, params);
      return { data: (data as T) ?? null, error: error ? new Error(error.message) : null };
    },
  },
};
