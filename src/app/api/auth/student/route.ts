import { NextRequest } from 'next/server';
import { RtdbConfigError } from '@/lib/server/rtdb';
import { safeEqual } from '@/lib/server/session';
import { readStudent } from '@/lib/server/lms-store';
import { clearPinFailures, clientKey, json, pinLocked, recordPinFailure, sameOrigin, setSessionCookie } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const ID = /^[A-Za-z0-9_.:@+-]{1,200}$/;

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ ok: false, error: 'forbidden' }, 403);
  if (!process.env.LMS_SESSION_SECRET?.trim()) return json({ ok: false, error: 'session_not_configured' }, 503);

  let studentId = '';
  let pin = '';
  try {
    const body = await req.json() as { studentId?: unknown; pin?: unknown };
    if (typeof body.studentId === 'string') studentId = body.studentId;
    if (typeof body.pin === 'string') pin = body.pin;
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (!ID.test(studentId) || pin.length < 4 || pin.length > 20) {
    return json({ ok: false, error: 'unauthorized' }, 401);
  }

  const key = `student:${studentId}:${clientKey(req)}`;
  if (pinLocked(key)) return json({ ok: false, error: 'rate_limited' }, 429);

  try {
    const student = await readStudent(studentId);
    const storedPin = student && typeof student.pin === 'number' && Number.isFinite(student.pin)
      ? String(student.pin)
      : student && typeof student.pin === 'string' && student.pin.trim()
        ? student.pin
        : '1111';
    if (!student || !safeEqual(pin, storedPin)) {
      recordPinFailure(key);
      return json({ ok: false, error: 'unauthorized' }, 401);
    }
    clearPinFailures(key);
    const saved = await setSessionCookie({ role: 'student', studentId });
    if (!saved) return json({ ok: false, error: 'session_not_configured' }, 503);
    return json({
      ok: true,
      role: 'student',
      student: {
        id: studentId,
        name: typeof student.name === 'string' ? student.name : '',
        grade: typeof student.grade === 'string' ? student.grade : '',
        classGroup: typeof student.classGroup === 'string' ? student.classGroup : '',
      },
    });
  } catch (error) {
    if (error instanceof RtdbConfigError) return json({ ok: false, error: 'database_not_configured' }, 503);
    return json({ ok: false, error: 'read_failed' }, 502);
  }
}
