import { NextRequest, NextResponse } from 'next/server';
import { initialData } from '@/lib/mockData';

const SB_URL = process.env.SUPABASE_URL || '';
const SB_KEY = process.env.SUPABASE_KEY || '';
const FB_URL = 'https://gongteo--lms-default-rtdb.firebaseio.com';

const TABLES = ['students', 'attendance', 'homework', 'tests', 'attitude', 'conditions', 'makeup', 'settings'];
const mockMode = process.env.NODE_ENV !== 'production' && process.env.LMS_MOCK_MODE === '1';
let mockDb: Record<string, Record<string, unknown>> | null = null;

function developmentDb() {
  if (!mockDb) {
    const byId = (items: { id: string }[]) => Object.fromEntries(items.map(item => [item.id, item]));
    mockDb = {
      students: byId(initialData.students), attendance: byId(initialData.attendanceRecords),
      homework: byId(initialData.dayHomeworks), tests: byId(initialData.testRecords),
      attitude: byId(initialData.attitudeRecords), conditions: byId(initialData.dollarConditions),
      makeup: byId(initialData.makeupRequests), settings: { attitudeDollar: initialData.attitudeDollarSettings },
      reports: {}, awardRecords: {}, shopItems: byId(initialData.shopItems), purchases: byId(initialData.purchases),
    };
  }
  return mockDb;
}

function sbHeaders(extra?: Record<string, string>) {
  return {
    'apikey': SB_KEY,
    'Authorization': `Bearer ${SB_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

async function fbFallback(path: string) {
  const res = await fetch(`${FB_URL}/${path}.json`, { cache: 'no-store' });
  return NextResponse.json(await res.json());
}

export async function GET(req: NextRequest) {
  const path = new URL(req.url).searchParams.get('path') || 'lms';

  if (mockMode) {
    const parts = path.split('/').filter(Boolean);
    const db = developmentDb();
    return NextResponse.json(parts.length <= 1 ? db : parts.length === 2 ? db[parts[1]] ?? null : db[parts[1]]?.[parts[2]] ?? null);
  }

  if (!SB_URL) return fbFallback(path);

  // Check Supabase health before using it
  const probe = await fetch(`${SB_URL}/rest/v1/students?select=id&limit=1`, {
    headers: sbHeaders(),
    cache: 'no-store',
  }).catch(() => null);

  if (!probe || !probe.ok) return fbFallback(path);

  const results = await Promise.all(
    TABLES.map(async table => {
      try {
        const res = await fetch(`${SB_URL}/rest/v1/${table}?select=*`, {
          headers: sbHeaders(),
          next: { revalidate: 5 },
        });
        const rows: { id: string; data: unknown }[] = await res.json().catch(() => []);
        const obj: Record<string, unknown> = {};
        if (Array.isArray(rows)) {
          rows.forEach(row => { if (row.id) obj[row.id] = row.data; });
        }
        return [table, obj] as const;
      } catch {
        return [table, {}] as const;
      }
    })
  );

  return NextResponse.json(Object.fromEntries(results));
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { path, data, method } = body;

  if (mockMode) {
    const parts = typeof path === 'string' ? path.split('/').filter(Boolean) : [];
    if (parts.length !== 3 || parts[0] !== 'lms') return NextResponse.json({ ok: false }, { status: 400 });
    const db = developmentDb();
    db[parts[1]] ??= {};
    if (method === 'DELETE') delete db[parts[1]][parts[2]];
    else db[parts[1]][parts[2]] = data;
    return NextResponse.json({ ok: true });
  }

  const fbWrite = async () => {
    const res = await fetch(`${FB_URL}/${path}.json`, {
      method: method || 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: method === 'DELETE' ? undefined : JSON.stringify(data),
    });
    return NextResponse.json({ ok: true, result: await res.json().catch(() => null) });
  };

  if (!SB_URL) return fbWrite();

  const parts = path.split('/');
  const table = parts[1];
  const id = parts[2];
  if (!table || !id) return NextResponse.json({ ok: false });

  try {
    if (method === 'DELETE') {
      const res = await fetch(`${SB_URL}/rest/v1/${table}?id=eq.${encodeURIComponent(id)}`, {
        method: 'DELETE',
        headers: sbHeaders(),
      });
      if (!res.ok) return fbWrite();
    } else {
      const res = await fetch(`${SB_URL}/rest/v1/${table}`, {
        method: 'POST',
        headers: sbHeaders({ 'Prefer': 'resolution=merge-duplicates' }),
        body: JSON.stringify({ id, data }),
      });
      if (!res.ok) return fbWrite();
    }
    return NextResponse.json({ ok: true });
  } catch {
    return fbWrite();
  }
}
