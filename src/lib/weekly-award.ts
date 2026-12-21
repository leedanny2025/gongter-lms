import type { AppData, AwardRecord, Student } from './types';
import { initialData } from './mockData';
import { getWeekConfirmedTestIds, getWeeklyProgress } from './weekly-progress';
import { getPrevWeek, getWeekKey } from './utils';

type Snapshot = Record<string, unknown>;
const values = <T>(value: unknown): T[] => Object.values((value || {}) as Record<string, T>).filter(Boolean);
export const completedAwardWeek = (now = new Date()) => getPrevWeek(getWeekKey(now));

export function planWeeklyAward(data: Snapshot, week: string, now = new Date()) {
  if (!/^\d{4}-W\d{2}$/.test(week) || week > completedAwardWeek(now)) throw new Error('Only completed weeks can be awarded');
  const runs = (data.weeklyAwardRuns || {}) as Record<string, unknown>;
  const alreadyCompleted = Boolean(runs[week]);
  const conditions = values<AppData['dollarConditions'][number]>(data.conditions);
  const records = values<AwardRecord>(data.awardRecords);
  const state: AppData = {
    ...initialData,
    students: values<Student>(data.students),
    attendanceRecords: values(data.attendance), dayHomeworks: values(data.homework),
    testRecords: values(data.tests), attitudeRecords: values(data.attitude), awardRecords: records,
    dollarConditions: conditions.length ? conditions : initialData.dollarConditions,
    attitudeDollarSettings: (data.settings as { attitudeDollar?: AppData['attitudeDollarSettings'] })?.attitudeDollar ?? initialData.attitudeDollarSettings,
  };
  const students = { ...(data.students as Record<string, Student>) };
  const awardRecords = { ...(data.awardRecords as Record<string, AwardRecord>) };
  let count = 0, total = 0;
  for (const [key, student] of Object.entries(students)) {
    if (!student?.id) continue;
    const progress = getWeeklyProgress(state, student, week);
    // Legacy ledgers may have a balance update without a receipt. Never pay it twice.
    const paid = Math.max(progress.awarded, Number(student.weeklyDollarsAwarded?.[week]) || 0);
    const amount = Math.max(0, progress.earned - paid);
    if (!Number.isFinite(amount) || amount <= 0) continue;
    const baseId = `auto-${week}-${student.id}`;
    const id = awardRecords[baseId] ? `auto-${week}-${student.id}-additional-${paid}` : baseId;
    if (awardRecords[id]) continue;
    students[key] = { ...student, dollars: (Number(student.dollars) || 0) + amount,
      weeklyDollarsAwarded: { ...student.weeklyDollarsAwarded, [week]: paid + amount } };
    awardRecords[id] = {
      id, studentId: student.id, studentName: student.name, amount, week, awardedAt: now.toISOString(),
      reason: paid > 0 ? (progress.payableAdditionalExamDollars > 0 ? '추가 달러 (시험 승인 반영)' : '추가 달러') : '주간 달러 지급',
      includedTestIds: getWeekConfirmedTestIds({ ...state, awardRecords: Object.values(awardRecords) }, student.id, week),
    };
    count++; total += amount;
  }
  if (alreadyCompleted && count === 0) return { data, week, count: 0, total: 0, alreadyCompleted: true };
  return { data: { ...data, students, awardRecords, weeklyAwardRuns: { ...runs, [week]: { completedAt: now.toISOString(), count: ((runs[week] as { count?: number } | undefined)?.count || 0) + count, total: ((runs[week] as { total?: number } | undefined)?.total || 0) + total } } }, week, count, total, alreadyCompleted: false };
}

export async function settleWeeklyAward(url: string, week: string, dryRun: boolean, request: typeof fetch = fetch) {
  for (let attempt = 0; attempt < 5; attempt++) {
    const response = await request(url, { cache: 'no-store', headers: { 'X-Firebase-ETag': 'true' } });
    if (!response.ok) throw new Error(`Database read failed: ${response.status}`);
    const data = await response.json();
    if (!data || typeof data !== 'object' || !data.students) throw new Error('Missing student data');
    const plan = planWeeklyAward(data, week);
    const result = { ok: true, week, awardedCount: plan.count, total: plan.total, alreadyCompleted: plan.alreadyCompleted, dryRun };
    if (dryRun || plan.alreadyCompleted) return result;
    const etag = response.headers.get('etag');
    if (!etag) throw new Error('Missing database concurrency token');
    // Balance, receipts and completion marker commit together, only if nothing changed.
    const write = await request(url, { method: 'PUT', headers: { 'Content-Type': 'application/json', 'if-match': etag }, body: JSON.stringify(plan.data) });
    if (write.status === 412) continue;
    if (!write.ok) throw new Error(`Database award failed: ${write.status}`);
    return result;
  }
  throw new Error('Database busy; retry required');
}
