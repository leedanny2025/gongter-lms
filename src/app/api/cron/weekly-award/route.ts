import { NextRequest, NextResponse } from 'next/server';
import { getPrevWeek, getWeekKey } from '@/lib/utils';
import { getWeekConfirmedTestIds, getWeeklyProgress } from '@/lib/weekly-progress';
import { initialData } from '@/lib/mockData';
import type { AppData, AttitudeDollarSettings, AttendanceRecord, AwardRecord, DayHomework, DollarCondition, MakeupRequest, PurchaseRecord, ShopItem, Student, StudentReport, TestRecord, AttitudeRecord } from '@/lib/types';

const FB_URL = 'https://gongteo--lms-default-rtdb.firebaseio.com';

async function fbRead(path: string) {
  const res = await fetch(`${FB_URL}/${path}.json`, { cache: 'no-store' });
  return res.json();
}

async function fbWrite(path: string, data: unknown) {
  await fetch(`${FB_URL}/${path}.json`, {
    method: data === null ? 'DELETE' : 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: data === null ? undefined : JSON.stringify(data),
  });
}

function toArr<T>(val: unknown): T[] {
  if (!val) return [];
  if (Array.isArray(val)) return val.filter(Boolean) as T[];
  return Object.values(val as object).filter(Boolean) as T[];
}

function toAppData(data: Record<string, unknown>, currentWeek: string): AppData {
  const conditions = toArr<DollarCondition>(data.conditions);
  return {
    students: toArr<Student>(data.students),
    dollarConditions: conditions.length ? conditions : initialData.dollarConditions,
    dayHomeworks: toArr<DayHomework>(data.homework),
    testRecords: toArr<TestRecord>(data.tests),
    attendanceRecords: toArr<AttendanceRecord>(data.attendance),
    attitudeRecords: toArr<AttitudeRecord>(data.attitude),
    makeupRequests: toArr<MakeupRequest>(data.makeup),
    attitudeDollarSettings: ((data.settings as Record<string, unknown> | undefined)?.attitudeDollar as AttitudeDollarSettings) ?? initialData.attitudeDollarSettings,
    weeklyReports: [],
    reports: toArr<StudentReport>(data.reports),
    currentWeek,
    shopItems: toArr<ShopItem>(data.shopItems),
    purchases: toArr<PurchaseRecord>(data.purchases),
    awardRecords: toArr<AwardRecord>(data.awardRecords),
  };
}

export async function GET(req: NextRequest) {
  // Vercel cron sends Authorization: Bearer <CRON_SECRET>
  const secret = process.env.CRON_SECRET;
  if (secret) {
    const auth = req.headers.get('authorization');
    if (auth !== `Bearer ${secret}`) {
      return NextResponse.json({ ok: false }, { status: 401 });
    }
  }

  try {
    const data = await fbRead('lms');
    if (!data || typeof data !== 'object') {
      return NextResponse.json({ ok: false, error: 'no data' }, { status: 500 });
    }

    const currentWeek = getWeekKey();
    const previousWeek = getPrevWeek(currentWeek);
    const state = toAppData(data as Record<string, unknown>, currentWeek);
    if (state.students.length === 0 || state.dollarConditions.length === 0) {
      return NextResponse.json({ ok: true, message: 'no conditions or students' });
    }

    const awardedStudents: { studentId: string; week: string; amount: number }[] = [];
    const newAwardRecords = [...state.awardRecords];
    const weeksToSettle = [previousWeek, currentWeek];

    for (const week of weeksToSettle) {
      for (const student of state.students) {
        const progress = getWeeklyProgress({ ...state, awardRecords: newAwardRecords }, student, week);
        if (progress.remaining <= 0) continue;

        const additional = progress.awarded > 0;
        const amount = progress.remaining;
        const awardRecord: AwardRecord = {
          id: `${Date.now()}-${student.id}-${week}-${Math.random().toString(36).slice(2, 8)}`,
          studentId: student.id,
          studentName: student.name,
          amount,
          week,
          awardedAt: new Date().toISOString(),
          reason: additional
            ? (progress.payableAdditionalExamDollars > 0 ? '추가 달러 (시험 승인 반영)' : '추가 달러')
            : '주간 달러 지급',
          includedTestIds: getWeekConfirmedTestIds({ ...state, awardRecords: newAwardRecords }, student.id, week),
        };

        const currentDollars = Number(student.dollars) || 0;
        const updatedWeeklyAwarded = {
          ...(student.weeklyDollarsAwarded || {}),
          [week]: (student.weeklyDollarsAwarded?.[week] || 0) + amount,
        };
        const updatedStudent = {
          ...student,
          dollars: currentDollars + amount,
          weeklyDollarsAwarded: updatedWeeklyAwarded,
          weeklyPendingDollars: 0,
        };

        await fbWrite(`lms/students/${student.id}`, updatedStudent);
        student.dollars = updatedStudent.dollars;
        student.weeklyDollarsAwarded = updatedWeeklyAwarded;
        newAwardRecords.push(awardRecord);
        awardedStudents.push({ studentId: student.id, week, amount });
      }
    }

    if (newAwardRecords.length > state.awardRecords.length) {
      await fbWrite('lms/awardRecords', newAwardRecords);
    }

    return NextResponse.json({
      ok: true,
      week: currentWeek,
      previousWeek,
      awardedCount: awardedStudents.length,
      awardedStudents,
    });
  } catch (e) {
    return NextResponse.json({ ok: false, error: String(e) }, { status: 500 });
  }
}
