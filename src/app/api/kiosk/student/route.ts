import { NextRequest } from 'next/server';
import { RtdbConfigError } from '@/lib/server/rtdb';
import { collectionEntries, isRecord } from '@/lib/server/access';
import { readCollection, readStudents } from '@/lib/server/lms-store';
import { json } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ID = /^[A-Za-z0-9_.:@+-]{1,200}$/;

function seoulToday(): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Seoul', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(new Date());
  return ['year', 'month', 'day'].map(type => parts.find(part => part.type === type)?.value ?? '').join('-');
}

function text(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function todayAttendance(attendance: unknown, studentId: string, today: string) {
  const matches = collectionEntries(attendance)
    .map(([, row]) => row)
    .filter(row => row.studentId === studentId && row.date === today);
  const row = matches[matches.length - 1];
  if (!row) return null;
  const status = row.status === 'late' || row.status === 'absent' || row.status === 'present' ? row.status : 'present';
  return {
    id: text(row.id),
    date: text(row.date),
    checkInTime: text(row.checkInTime),
    checkOutTime: text(row.checkOutTime) || undefined,
    status,
  };
}

function card(id: string, row: Record<string, unknown>, attendance: unknown, today: string) {
  const name = text(row.name);
  if (!name) return null;
  const times = isRecord(row.scheduleTimes)
    ? Object.fromEntries(Object.entries(row.scheduleTimes).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
    : undefined;
  return {
    id: text(row.id) || id,
    name,
    grade: text(row.grade),
    classGroup: text(row.classGroup),
    scheduleDays: Array.isArray(row.scheduleDays) ? row.scheduleDays.filter((day): day is string => typeof day === 'string') : [],
    scheduleTimes: times,
    scheduleTime: text(row.scheduleTime),
    todayAttendance: todayAttendance(attendance, text(row.id) || id, today),
  };
}

export async function GET(req: NextRequest) {
  const id = req.nextUrl.searchParams.get('id')?.trim() || '';
  const name = req.nextUrl.searchParams.get('name')?.trim() || '';
  if (id && !ID.test(id)) return json({ students: [] });
  if (!id && !name) return json({ students: [] });
  if (name.length > 40) return json({ students: [] });

  try {
    const today = seoulToday();
    const [students, attendance] = await Promise.all([readStudents(), readCollection('attendance')]);
    const rows = collectionEntries(students)
      .map(([key, row]) => card(key, row, attendance, today))
      .filter((row): row is NonNullable<typeof row> => !!row);
    const matched = id ? rows.filter(row => row.id === id) : rows.filter(row => row.name === name);
    return json({ students: matched.slice(0, 20) });
  } catch (error) {
    if (error instanceof RtdbConfigError) return json({ ok: false, error: 'database_not_configured' }, 503);
    return json({ ok: false, error: 'read_failed' }, 502);
  }
}
