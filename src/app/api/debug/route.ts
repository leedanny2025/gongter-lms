import { currentSession, json } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const SB_URL = process.env.SUPABASE_URL || '';
const SB_KEY = process.env.SUPABASE_KEY || '';

export async function GET() {
  const session = await currentSession();
  if (!session || session.role !== 'admin') return json({ ok: false, error: 'unauthorized' }, 401);
  if (!SB_URL) return json({ error: 'No SUPABASE_URL' });

  const res = await fetch(`${SB_URL}/rest/v1/students?select=id`, {
    headers: {
      apikey: SB_KEY,
      Authorization: `Bearer ${SB_KEY}`,
    },
    cache: 'no-store',
  });
  const rows = await res.json().catch(() => []);
  return json({ status: res.status, ok: res.ok, count: Array.isArray(rows) ? rows.length : 0 });
}
