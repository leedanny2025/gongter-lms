import { NextRequest } from 'next/server';
import { safeEqual } from '@/lib/server/session';
import { clearPinFailures, clientKey, json, pinLocked, recordPinFailure, sameOrigin, setSessionCookie } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  if (!sameOrigin(req)) return json({ ok: false, error: 'forbidden' }, 403);
  const expected = process.env.ADMIN_PIN?.trim();
  if (!expected) return json({ ok: false, error: 'admin_pin_not_configured' }, 503);
  if (!process.env.LMS_SESSION_SECRET?.trim()) return json({ ok: false, error: 'session_not_configured' }, 503);

  let pin = '';
  try {
    const body = await req.json() as { pin?: unknown };
    if (typeof body.pin === 'string') pin = body.pin;
  } catch {
    return json({ ok: false, error: 'bad_request' }, 400);
  }
  if (pin.length < 4 || pin.length > 20) return json({ ok: false, error: 'unauthorized' }, 401);

  const key = `admin:${clientKey(req)}`;
  if (pinLocked(key)) return json({ ok: false, error: 'rate_limited' }, 429);
  if (!safeEqual(pin, expected)) {
    recordPinFailure(key);
    return json({ ok: false, error: 'unauthorized' }, 401);
  }
  clearPinFailures(key);
  const saved = await setSessionCookie({ role: 'admin' });
  if (!saved) return json({ ok: false, error: 'session_not_configured' }, 503);
  return json({ ok: true, role: 'admin' });
}
