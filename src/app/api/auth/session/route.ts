import { clearSessionCookie, currentSession, json } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  const session = await currentSession();
  if (!session) return json({ role: null });
  if (session.role === 'admin') return json({ role: 'admin' });
  return json({ role: 'student', studentId: session.studentId });
}

export async function POST() {
  await clearSessionCookie();
  return json({ ok: true });
}
