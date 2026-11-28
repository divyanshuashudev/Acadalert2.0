import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;

export function isSupabaseConfigured(): boolean {
  const url = process.env.SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY;
  return Boolean(url && key);
}

function getSupabaseAdmin(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  if (!cachedClient) {
    const url = process.env.SUPABASE_URL!;
    const key = (process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY)!;
    cachedClient = createClient(url, key, {
      auth: { persistSession: false, autoRefreshToken: false },
    });
  }
  return cachedClient;
}

export async function mirrorBatchToSupabase(params: {
  attendanceRows: Array<Record<string, unknown>>;
  marksRows: Array<Record<string, unknown>>;
  sourceSystem: string;
}): Promise<{ mirrored: boolean; error?: string }> {
  const sb = getSupabaseAdmin();
  if (!sb) {
    return { mirrored: false };
  }

  try {
    const chunkSize = 250;
    let totalAtt = 0;
    let totalMk = 0;

    for (let i = 0; i < params.attendanceRows.length; i += chunkSize) {
      const chunk = params.attendanceRows.slice(i, i + chunkSize);
      const { data, error } = await sb.rpc('upsert_attendance_batch', {
        p_rows: chunk,
        p_source_system: params.sourceSystem,
      });
      if (error) throw new Error(error.message);
      totalAtt += Number((data as { rows_upserted?: number } | null)?.rows_upserted ?? chunk.length);
    }

    for (let i = 0; i < params.marksRows.length; i += chunkSize) {
      const chunk = params.marksRows.slice(i, i + chunkSize);
      const { data, error } = await sb.rpc('upsert_marks_batch', {
        p_rows: chunk,
        p_source_system: params.sourceSystem,
      });
      if (error) throw new Error(error.message);
      totalMk += Number((data as { rows_upserted?: number } | null)?.rows_upserted ?? chunk.length);
    }

    await sb.from('ingestion_logs').insert({
      source: params.sourceSystem,
      rows_received: params.attendanceRows.length + params.marksRows.length,
      rows_upserted: totalAtt + totalMk,
      rows_rejected: 0,
      error_summary: [],
    });

    return { mirrored: true };
  } catch (err) {
    return {
      mirrored: false,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}
