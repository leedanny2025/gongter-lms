import { NextRequest, NextResponse } from 'next/server';
import { completedAwardWeek, settleWeeklyAward } from '@/lib/weekly-award';

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ ok: false }, { status: 401 });
  }
  try {
    const week = req.nextUrl.searchParams.get('week') || completedAwardWeek();
    const result = await settleWeeklyAward('https://gongteo--lms-default-rtdb.firebaseio.com/lms.json', week, req.nextUrl.searchParams.get('dryRun') === '1');
    return NextResponse.json(result);
  } catch (error) {
    console.error('Weekly award failed', error);
    return NextResponse.json({ ok: false, error: 'Weekly award failed; safe to retry' }, { status: 500 });
  }
}
