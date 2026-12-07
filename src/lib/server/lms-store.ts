import { rtdbDelete, rtdbGet, rtdbPut } from './rtdb';
import { isRecord } from './access';

const SB_TABLES = new Set(['students', 'attendance', 'homework', 'tests', 'attitude', 'conditions', 'makeup', 'settings']);

type Backend = 'supabase' | 'firebase';

let backendCache: { at: number; backend: Backend } | null = null;

function supabaseConfig(): { url: string; key: string } | null {
  const url = process.env.SUPABASE_URL?.trim() || '';
  const key = process.env.SUPABASE_KEY?.trim() || '';
  if (!url || !key) return null;
  return { url, key };
}

function sbHeaders(key: string, extra?: Record<string, string>) {
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function supabaseHasRows(config: { url: string; key: string }, table: 'students' | 'tests'): Promise<boolean> {
  const response = await fetch(`${config.url}/rest/v1/${table}?select=id&limit=1`, {
    headers: sbHeaders(config.key),
    cache: 'no-store',
  });
  if (!response.ok) return false;
  const rows = await response.json().catch(() => []);
  return Array.isArray(rows) && rows.length > 0;
}

async function activeBackend(): Promise<Backend> {
  if (backendCache && Date.now() - backendCache.at < 15000) return backendCache.backend;
  const config = supabaseConfig();
  let backend: Backend = 'firebase';
  if (config) {
    try {
      const hasStudents = await supabaseHasRows(config, 'students');
      const hasTests = hasStudents || await supabaseHasRows(config, 'tests');
      if (hasStudents || hasTests) backend = 'supabase';
    } catch {
      backend = 'firebase';
    }
  }
  backendCache = { at: Date.now(), backend };
  return backend;
}

function rowsToMap(rows: unknown): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (!Array.isArray(rows)) return out;
  for (const row of rows) {
    if (!isRecord(row) || typeof row.id !== 'string' || !row.id) continue;
    out[row.id] = row.data;
  }
  return out;
}

async function supabaseTable(config: { url: string; key: string }, table: string): Promise<Record<string, unknown>> {
  const response = await fetch(`${config.url}/rest/v1/${table}?select=*`, {
    headers: sbHeaders(config.key),
    cache: 'no-store',
  });
  if (!response.ok) return {};
  return rowsToMap(await response.json().catch(() => []));
}

export async function readLms(): Promise<Record<string, unknown>> {
  if (await activeBackend() === 'supabase') {
    const config = supabaseConfig();
    if (config) {
      const tables = ['students', 'attendance', 'homework', 'tests', 'attitude', 'conditions', 'makeup', 'settings'];
      const pairs = await Promise.all(tables.map(async table => [table, await supabaseTable(config, table)] as const));
      return Object.fromEntries(pairs);
    }
  }
  const data = await rtdbGet('lms');
  return isRecord(data) ? data : {};
}

export async function readStudents(): Promise<Record<string, unknown>> {
  if (await activeBackend() === 'supabase') {
    const config = supabaseConfig();
    if (config) return supabaseTable(config, 'students');
  }
  const data = await rtdbGet('lms/students');
  return isRecord(data) ? data : {};
}

export async function readStudent(id: string): Promise<Record<string, unknown> | null> {
  if (await activeBackend() === 'supabase') {
    const config = supabaseConfig();
    if (config) {
      const response = await fetch(`${config.url}/rest/v1/students?select=data&id=eq.${encodeURIComponent(id)}`, {
        headers: sbHeaders(config.key),
        cache: 'no-store',
      });
      if (response.ok) {
        const rows = await response.json().catch(() => []);
        if (Array.isArray(rows) && isRecord(rows[0]?.data)) return rows[0].data as Record<string, unknown>;
      }
    }
  }
  const data = await rtdbGet(`lms/students/${id}`);
  return isRecord(data) ? data : null;
}

export async function readCollection(collection: string): Promise<unknown> {
  if (await activeBackend() === 'supabase' && SB_TABLES.has(collection)) {
    const config = supabaseConfig();
    if (config) return supabaseTable(config, collection);
  }
  return rtdbGet(`lms/${collection}`);
}

async function writeSupabase(collection: string, id: string, data: unknown): Promise<boolean> {
  const config = supabaseConfig();
  if (!config || !SB_TABLES.has(collection)) return false;
  const response = await fetch(`${config.url}/rest/v1/${collection}`, {
    method: 'POST',
    headers: sbHeaders(config.key, { Prefer: 'resolution=merge-duplicates' }),
    body: JSON.stringify({ id, data }),
    cache: 'no-store',
  });
  return response.ok;
}

async function deleteSupabase(collection: string, id: string): Promise<boolean> {
  const config = supabaseConfig();
  if (!config || !SB_TABLES.has(collection)) return false;
  const response = await fetch(`${config.url}/rest/v1/${collection}?id=eq.${encodeURIComponent(id)}`, {
    method: 'DELETE',
    headers: sbHeaders(config.key),
    cache: 'no-store',
  });
  return response.ok;
}

export async function writeRecord(collection: string, id: string, data: unknown): Promise<void> {
  if (await activeBackend() === 'supabase' && await writeSupabase(collection, id, data)) return;
  await rtdbPut(`lms/${collection}/${id}`, data);
}

export async function deleteRecord(collection: string, id: string): Promise<void> {
  if (await activeBackend() === 'supabase' && await deleteSupabase(collection, id)) return;
  await rtdbDelete(`lms/${collection}/${id}`);
}

export async function resetCollection(collection: 'attendance' | 'attitude'): Promise<void> {
  if (await activeBackend() === 'supabase') {
    const config = supabaseConfig();
    if (config) {
      const response = await fetch(`${config.url}/rest/v1/${collection}?id=not.is.null`, {
        method: 'DELETE',
        headers: sbHeaders(config.key),
        cache: 'no-store',
      });
      if (!response.ok) throw new Error(`reset failed (${response.status})`);
      return;
    }
  }
  await rtdbDelete(`lms/${collection}`);
}

export async function readRecord(collection: string, id: string): Promise<unknown> {
  if (await activeBackend() === 'supabase' && SB_TABLES.has(collection)) {
    const config = supabaseConfig();
    if (config) {
      const response = await fetch(`${config.url}/rest/v1/${collection}?select=data&id=eq.${encodeURIComponent(id)}`, {
        headers: sbHeaders(config.key),
        cache: 'no-store',
      });
      if (response.ok) {
        const rows = await response.json().catch(() => []);
        if (Array.isArray(rows) && rows.length > 0) return isRecord(rows[0]) ? rows[0].data ?? null : null;
      }
    }
  }
  return rtdbGet(`lms/${collection}/${id}`);
}
