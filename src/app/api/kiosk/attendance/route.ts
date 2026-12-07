import { NextRequest } from 'next/server';
import { RtdbConfigError } from '@/lib/server/rtdb';
import { collectionEntries, isRecord } from '@/lib/server/access';
import { readCollection, readStudent, writeRecord } from '@/lib/server/lms-store';
import { json, sameOrigin } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ID = /^[A-Za-z0-9_.:@+-]{1,200}$/;

function seoulNow(date = new Date()) {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    weekday: 'short',
  }).formatToParts(date);
  const get = (type: string) => parts.find(part => part.type === type)?.value ?? '';
  const dayMap: Record<string, string> = { Sun: 'sun', Mon: 'mon', Tue: 'tue', Wed: 'wed', Thu: 'thu', Fri: 'fri', Sat: 'sat' };
  return {
    date: `${get('year')}-${get('month')}-${get('day')}`,
    time: `${get('hour')}:${get('minute')}`,
    day: dayMap[get('weekday').slice(0, 3)] || 'mon',
  };
}

function scheduleTime(student: Record<string, unknown>, day: string): string {
  if (isRecord(student.scheduleTimes) && typeof student.scheduleTimes[day] === 'string' && student.scheduleTimes[day]) {
    return student.scheduleTimes[day] as string;
  }
  return typeof student.scheduleTime === 'string' ? student.scheduleTime : '';
}

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ ok: false, error: 'forbidden' }, 403);
  let studentId = '';
  let action: 'checkin' | 'checkout' | '' = '';
  try {
    const body = await req.json() as { studentId?: unknown; action?: unknown };
    if (typeof body.studentId === 'string') studentId = body.studentId;
    if (body.action === 'checkin' || body.action === 'checkout') action = body.action;
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!ID.test(studentId) || !action) return json({ ok: false, error: 'bad_request' }, 400);

  try {
    const student = await readStudent(studentId);
    if (!student) return json({ ok: false, error: 'not_found' }, 404);
    const clock = seoulNow();
    const attendance = await readCollection('attendance');
    const existing = collectionEntries(attendance)
      .map(([key, row]) => ({ key, row }))
      .filter(item => item.row.studentId === studentId && item.row.date === clock.date)
      .at(-1);

    if (action === 'checkin' && existing) {
      return json({
        ok: true,
        already: true,
        action,
        time: typeof existing.row.checkInTime === 'string' ? existing.row.checkInTime : clock.time,
        status: existing.row.status === 'late' ? 'late' : 'present',
      });
    }

    const planned = scheduleTime(student, clock.day);
    const late = action === 'checkin' && !!planned && clock.time > planned;
    const status = late ? 'late' : 'present';
    const id = existing?.key || `a${Date.now()}`;
    const record = {
      ...(existing?.row ?? {}),
      id,
      studentId,
      studentName: typeof student.name === 'string' ? student.name : '',
      classGroup: typeof student.classGroup === 'string' ? student.classGroup : '',
      date: clock.date,
      checkInTime: action === 'checkin' ? clock.time : (typeof existing?.row.checkInTime === 'string' ? existing.row.checkInTime : ''),
      checkOutTime: action === 'checkout' ? clock.time : (typeof existing?.row.checkOutTime === 'string' ? existing.row.checkOutTime : undefined),
      status: action === 'checkin' ? status : (existing?.row.status === 'late' || existing?.row.status === 'absent' ? existing.row.status : 'present'),
    };
    await writeRecord('attendance', id, record);
    return json({
      ok: true,
      already: false,
      action,
      time: action === 'checkin' ? clock.time : clock.time,
      status: record.status,
    });
  } catch (error) {
    if (error instanceof RtdbConfigError) return json({ ok: false, error: 'database_not_configured' }, 503);
    return json({ ok: false, error: 'write_failed' }, 502);
  }
}
