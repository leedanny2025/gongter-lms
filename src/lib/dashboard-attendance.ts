import type { AttendanceRecord, Student } from './types';
import { koreanHoliday } from './korean-holidays';

const DAY_KEYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const DAY_NAMES = ['일', '월', '화', '수', '목', '금', '토'];

export function dashboardAttendance(start: string, end: string, scheduleDays: string[] | undefined, records: AttendanceRecord[], today: string, joinedAt?: string) {
  const configured = scheduleDays?.filter(day => DAY_KEYS.includes(day));
  const scheduled = new Set(configured?.length ? configured : ['mon', 'tue', 'wed', 'thu', 'fri']);
  const byDate = new Map(records.map(record => [record.date, record]));
  const slots: { date: string; day: string; status: AttendanceRecord['status'] | 'empty'; isMakeup?: boolean; excludedReason?: string; inferredAbsent?: boolean; eligible: boolean }[] = [];
  const cursor = new Date(`${start}T00:00:00Z`);
  while (cursor.toISOString().slice(0, 10) <= end) {
    const date = cursor.toISOString().slice(0, 10);
    if (scheduled.has(DAY_KEYS[cursor.getUTCDay()])) {
      const record = byDate.get(date);
      const excludedReason = !record && joinedAt && date < joinedAt.slice(0, 10) ? '등록 전' : !record ? koreanHoliday(date) : null;
      const eligible = Boolean(record || !excludedReason);
      const inferredAbsent = !record && eligible && date < today;
      slots.push({ date, day: DAY_NAMES[cursor.getUTCDay()], status: record?.status || (inferredAbsent ? 'absent' : 'empty'), isMakeup: record?.isMakeup, excludedReason: excludedReason || undefined, inferredAbsent, eligible });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  const scheduledDates = new Set(slots.map(slot => slot.date));
  const makeupSlots = [...byDate.values()].filter(record => record.date >= start && record.date <= end && !scheduledDates.has(record.date) && record.status !== 'absent').map(record => ({ date: record.date, day: DAY_NAMES[new Date(`${record.date}T00:00:00Z`).getUTCDay()] }));
  const extraAbsent = [...byDate.values()].filter(record => record.date >= start && record.date <= end && !scheduledDates.has(record.date) && record.status === 'absent').length;
  return {
    makeupSlots,
    makeupCount: makeupSlots.length + slots.filter(slot => slot.isMakeup && slot.status !== 'absent' && slot.status !== 'empty').length,
    slots,
    scheduledCount: slots.filter(slot => slot.eligible).length,
    attended: slots.filter(slot => slot.status === 'present' || slot.status === 'late').length,
    absent: slots.filter(slot => slot.status === 'absent').length + extraAbsent,
    extra: [...byDate.values()].filter(record => record.date >= start && record.date <= end && !scheduledDates.has(record.date) && record.status !== 'absent').length,
  };
}

export function dashboardMakeupNeeds(students: Student[], records: AttendanceRecord[], weekStart: string, weekEnd: string, today: string, selectedMonth = weekEnd.slice(0, 7)) {
  const month = /^20\d{2}-(0[1-9]|1[0-2])$/.test(selectedMonth) ? selectedMonth : weekEnd.slice(0, 7);
  const [year, monthNumber] = month.split('-').map(Number);
  const monthStart = `${month}-01`;
  const monthEnd = new Date(Date.UTC(year, monthNumber, 0)).toISOString().slice(0, 10);
  const rows = students.map(student => {
    const ownRecords = records.filter(record => record.studentId === student.id);
    const weeklyAbsentDays = dashboardAttendance(weekStart, weekEnd, student.scheduleDays, ownRecords, today, student.joinedAt).absent;
    const monthlyAbsentDays = dashboardAttendance(monthStart, monthEnd, student.scheduleDays, ownRecords, today, student.joinedAt).absent;
    return { studentId: student.id, name: student.name, classGroup: student.classGroup, weeklyAbsentDays, monthlyAbsentDays, weeklyHours: weeklyAbsentDays * 2, monthlyHours: monthlyAbsentDays * 2 };
  });
  return { month, rows, weeklyHours: rows.reduce((sum, row) => sum + row.weeklyHours, 0), monthlyHours: rows.reduce((sum, row) => sum + row.monthlyHours, 0), weeklyAbsentDays: rows.reduce((sum, row) => sum + row.weeklyAbsentDays, 0), monthlyAbsentDays: rows.reduce((sum, row) => sum + row.monthlyAbsentDays, 0) };
}
