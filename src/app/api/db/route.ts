import { NextRequest } from 'next/server';
import { RtdbConfigError } from '@/lib/server/rtdb';
import { authorizeWrite, scopeLmsData } from '@/lib/server/access';
import { deleteRecord, readLms, readRecord, resetCollection, writeRecord } from '@/lib/server/lms-store';
import { currentSession, json, sameOrigin } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function configured(error: unknown) {
  if (error instanceof RtdbConfigError) return json({ ok: false, error: 'database_not_configured' }, 503);
  return null;
}

export async function GET() {
  const session = await currentSession();
  if (!session) return json({ ok: false, error: 'unauthorized' }, 401);
  try {
    return json(scopeLmsData(await readLms(), session));
  } catch (error) {
    return configured(error) ?? json({ ok: false, error: 'read_failed' }, 502);
  }
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ ok: false, error: 'forbidden' }, 403);
  const session = await currentSession();
  if (!session) return json({ ok: false, error: 'unauthorized' }, 401);

  let body: { path?: unknown; data?: unknown; method?: unknown };
  try {
    body = await req.json();
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }

  try {
    let existing: unknown = null;
    if (session.role === 'student' && body.method === 'PUT' && typeof body.path === 'string') {
      const parts = body.path.split('/').filter(Boolean);
      if (parts.length === 3) existing = await readRecord(parts[1], parts[2]);
    }
    const decision = authorizeWrite(session, body, existing);
    if (!decision.ok) return json({ ok: false, error: decision.error }, decision.status);
    if (decision.op === 'reset') await resetCollection(decision.collection);
    else if (decision.op === 'delete') await deleteRecord(decision.collection, decision.id);
    else await writeRecord(decision.collection, decision.id, decision.data);
    return json({ ok: true });
  } catch (error) {
    return configured(error) ?? json({ ok: false, error: 'write_failed' }, 502);
  }
}
