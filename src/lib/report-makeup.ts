import type { AttendanceRecord, MakeupRequest } from './types';

export type MakeupAttendance = { date: string; time: string; source: 'attendance' | 'completed' };

export function reportMakeupAttendance(
  attendance: AttendanceRecord[],
  requests: MakeupRequest[],
  scheduledDays: string[],
): MakeupAttendance[] {
  const byDate = new Map<string, MakeupAttendance>();
  for (const record of attendance) {
    if (record.status !== 'present' && record.status !== 'late') continue;
    const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${record.date}T12:00:00`).getDay()];
    if (!record.isMakeup && (!scheduledDays.length || scheduledDays.includes(day))) continue;
    byDate.set(record.date, { date: record.date, time: record.checkInTime || '', source: 'attendance' });
  }
  for (const request of requests) {
    if (request.makeupMethod === 'assignment' || request.status === 'rejected' ||
      request.completionStatus === 'cancelled' || request.completionStatus === 'postponed' ||
      !(request.completionStatus === 'completed' || (request.completedHours || 0) > 0) ||
      !/^\d{4}-\d{2}-\d{2}$/.test(request.makeupDate) || byDate.has(request.makeupDate)) continue;
    byDate.set(request.makeupDate, { date: request.makeupDate, time: request.makeupTime || '', source: 'completed' });
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

export function isRegularAttendance(record: AttendanceRecord, scheduledDays: string[]) {
  if (record.isMakeup) return false;
  const day = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'][new Date(`${record.date}T12:00:00`).getDay()];
  return scheduledDays.includes(day);
}
