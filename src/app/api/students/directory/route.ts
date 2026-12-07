import { NextRequest } from 'next/server';
import { RtdbConfigError } from '@/lib/server/rtdb';
import { collectionEntries } from '@/lib/server/access';
import { readStudents } from '@/lib/server/lms-store';
import { matchName } from '@/lib/name-match';
import { json } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ID = /^[A-Za-z0-9_.:@+-]{1,200}$/;

function publicCard(id: string, row: Record<string, unknown>) {
  const name = typeof row.name === 'string' ? row.name : '';
  if (!name) return null;
  return {
    id: typeof row.id === 'string' && row.id ? row.id : id,
    name,
    grade: typeof row.grade === 'string' ? row.grade : '',
    classGroup: typeof row.classGroup === 'string' ? row.classGroup : '',
  };
}

export async function GET(req: NextRequest) {
  const query = req.nextUrl.searchParams.get('q')?.trim() || '';
  const id = req.nextUrl.searchParams.get('id')?.trim() || '';
  if (!query && !id) return json({ students: [] });
  if (id && !ID.test(id)) return json({ student: null });
  if (query && query.length > 40) return json({ students: [] });

  try {
    const students = await readStudents();
    const cards = collectionEntries(students)
      .map(([key, row]) => publicCard(key, row))
      .filter((row): row is NonNullable<typeof row> => !!row);
    if (id) return json({ student: cards.find(row => row.id === id) ?? null });
    return json({ students: cards.filter(row => matchName(row.name, query)).slice(0, 30) });
  } catch (error) {
    if (error instanceof RtdbConfigError) return json({ ok: false, error: 'database_not_configured' }, 503);
    return json({ ok: false, error: 'read_failed' }, 502);
  }
}
