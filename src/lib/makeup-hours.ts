import type { AttendanceRecord, MakeupRequest, Student } from './types';
import { dashboardAttendance } from './dashboard-attendance';
import { getLearningWeekRange } from './utils';

export interface MakeupHourSlot {
  key: string;
  date: string;
  hour: 1 | 2;
  request?: MakeupRequest;
  reservations?: { request: MakeupRequest; minutes: number; completedMinutes: number; waivedMinutes: number; assignmentMinutes: number }[];
}
export const activeMakeupRequest = (request: MakeupRequest) => request.status !== 'rejected' && request.completionStatus !== 'cancelled';
export const makeupMinutes = (hours: number) => Number.isFinite(hours) ? Math.max(0, Math.round(hours * 60)) : 0;
export const makeupDurationMinutes = (request: MakeupRequest) => makeupMinutes(request.durationHours ?? 1);
export function formatMakeupDuration(hours: number) {
  const minutes = makeupMinutes(hours), whole = Math.floor(minutes / 60), rest = minutes % 60;
  return [whole ? `${whole}시간` : '', rest ? `${rest}분` : ''].filter(Boolean).join(' ') || '0시간';
}
export function makeupCompletedMinutes(request: MakeupRequest) {
  if (!activeMakeupRequest(request) || request.status !== 'approved' || request.settlement === 'waived') return 0;
  const duration = makeupDurationMinutes(request);
  return request.completionStatus === 'completed' ? duration : Math.min(duration, makeupMinutes(request.completedHours || 0));
}
export function makeupWaivedMinutes(request: MakeupRequest) {
  return activeMakeupRequest(request) && request.status === 'approved' && request.settlement === 'waived' ? makeupDurationMinutes(request) : 0;
}
export function makeupAssignmentMinutes(request: MakeupRequest) {
  return activeMakeupRequest(request) && request.status === 'approved' && request.makeupMethod === 'assignment'
    ? Math.max(0, makeupDurationMinutes(request) - makeupCompletedMinutes(request)) : 0;
}
function reservations(slot: MakeupHourSlot) {
  return slot.reservations ?? (slot.request ? [{ request: slot.request, minutes: Math.min(60, makeupDurationMinutes(slot.request)), completedMinutes: Math.min(60, makeupCompletedMinutes(slot.request)), waivedMinutes: Math.min(60, makeupWaivedMinutes(slot.request)), assignmentMinutes: Math.min(60, makeupAssignmentMinutes(slot.request)) }] : []);
}
export function makeupSlotAvailableMinutes(slot: MakeupHourSlot, editingId?: string) {
  return Math.max(0, 60 - reservations(slot).filter(item => item.request.id !== editingId).reduce((sum, item) => sum + item.minutes, 0));
}
export function makeupHoursSummary(slots: MakeupHourSlot[]) {
  const completed = slots.reduce((sum, slot) => sum + Math.min(60, reservations(slot).reduce((total, item) => total + item.completedMinutes, 0)), 0);
  const waived = slots.reduce((sum, slot) => sum + Math.min(60, reservations(slot).reduce((total, item) => total + item.waivedMinutes, 0)), 0);
  const assignment = slots.reduce((sum, slot) => sum + Math.min(60, reservations(slot).reduce((total, item) => total + item.assignmentMinutes, 0)), 0);
  const registered = slots.reduce((sum, slot) => sum + 60 - makeupSlotAvailableMinutes(slot), 0);
  const total = slots.length * 60;
  return { total: total / 60, completed: completed / 60, waived: waived / 60, assignment: assignment / 60, registered: registered / 60, remaining: Math.max(0, total - completed - waived - assignment) / 60, unregistered: (total - registered) / 60 };
}

export function allocateMakeupHours(slots: MakeupHourSlot[], minutes: number, selectedKey: string, editingId?: string) {
  if (!Number.isSafeInteger(minutes) || minutes < 1) throw new Error('보충 시간은 1분 이상으로 입력해 주세요.');
  let remaining = minutes;
  const allocations: NonNullable<MakeupRequest['hourAllocations']> = [];
  for (const slot of slots.filter(item => item.key >= selectedKey)) {
    const assigned = Math.min(remaining, makeupSlotAvailableMinutes(slot, editingId));
    if (assigned) allocations.push({ hourKey: slot.key, durationHours: assigned / 60 });
    remaining -= assigned;
    if (!remaining) return allocations;
  }
  throw new Error('미등록 보충 시간보다 많이 입력했습니다. 기간을 넓히거나 시간을 조정해 주세요.');
}

export function makeupHourSlots(student: Student, attendance: AttendanceRecord[], requests: MakeupRequest[], start: string, end: string, today: string): MakeupHourSlot[] {
  const records = attendance.filter(record => record.studentId === student.id);
  const active = requests.filter(request => request.studentId === student.id && activeMakeupRequest(request)).sort((a, b) => (a.requestedAt || '').localeCompare(b.requestedAt || '') || (a.id || '').localeCompare(b.id || ''));
  // Resolve legacy unallocated bookings against their entire absence week so narrower
  // daily/monthly views never assign the same booking to a different missed hour.
  const legacyRanges = active.filter(request => !request.hourKey && !request.hourAllocations?.length && /^20\d{2}-W\d{2}$/.test(request.week)).map(request => getLearningWeekRange(request.week));
  const allStart = [start, ...legacyRanges.map(range => range.start)].sort()[0];
  const allEnd = [end, ...legacyRanges.map(range => range.end)].sort().at(-1)!;
  const scheduled = dashboardAttendance(allStart, allEnd, student.scheduleDays, records, today, student.joinedAt).slots;
  const scheduledDates = new Set(scheduled.map(slot => slot.date));
  const absentDates = [...new Set([
    ...scheduled.filter(slot => slot.status === 'absent').map(slot => slot.date),
    ...records.filter(record => record.date >= allStart && record.date <= allEnd && record.status === 'absent' && !scheduledDates.has(record.date)).map(record => record.date),
  ])].sort();
  const slots: MakeupHourSlot[] = absentDates.flatMap(date => ([1, 2] as const).map(hour => ({ key: `${date}#${hour}`, date, hour, reservations: [] })));
  const byKey = new Map(slots.map(slot => [slot.key, slot]));
  for (const request of active) {
    let completed = makeupCompletedMinutes(request);
    let waived = makeupWaivedMinutes(request);
    let assignment = makeupAssignmentMinutes(request);
    let duration = makeupDurationMinutes(request);
    let allocations = request.hourAllocations?.length ? request.hourAllocations : request.hourKey ? [{ hourKey: request.hourKey, durationHours: request.durationHours ?? 1 }] : undefined;
    if (!allocations?.length) {
      const period = /^20\d{2}-W\d{2}$/.test(request.week) ? getLearningWeekRange(request.week) : null;
      const targets = period ? slots.filter(slot => slot.date >= period.start && slot.date <= period.end) : [];
      allocations = [];
      for (const slot of targets) {
        const minutes = Math.min(duration, makeupSlotAvailableMinutes(slot));
        if (minutes) allocations.push({ hourKey: slot.key, durationHours: minutes / 60 });
        duration -= minutes;
        if (!duration) break;
      }
    }
    let unallocatedDuration = makeupDurationMinutes(request);
    for (const allocation of allocations) {
      const claimed = Math.min(unallocatedDuration, makeupMinutes(allocation.durationHours));
      const completedHere = Math.min(completed, claimed);
      const waivedHere = Math.min(waived, claimed);
      const assignmentHere = Math.min(assignment, claimed);
      completed -= completedHere; waived -= waivedHere; assignment -= assignmentHere; unallocatedDuration -= claimed;
      const slot = byKey.get(allocation.hourKey);
      if (!slot) continue;
      const minutes = Math.min(claimed, makeupSlotAvailableMinutes(slot));
      if (minutes) { slot.reservations!.push({ request, minutes, completedMinutes: Math.min(minutes, completedHere), waivedMinutes: Math.min(minutes, waivedHere), assignmentMinutes: Math.min(minutes, assignmentHere) }); slot.request ??= request; }
    }
  }
  return slots.filter(slot => slot.date >= start && slot.date <= end);
}

export function makeupHourLabel(request?: MakeupRequest) {
  if (!request) return '미등록';
  if (request.completionStatus === 'cancelled') return '취소';
  if (request.status === 'rejected') return '거절됨';
  if (request.settlement === 'waived') return '월간 소멸';
  if (request.status === 'approved' && makeupCompletedMinutes(request) >= makeupDurationMinutes(request)) return '완료';
  if (makeupCompletedMinutes(request) > 0) return '일부 완료';
  if (request.completionStatus === 'postponed') return '연기';
  if (request.status === 'pending') return '승인 대기';
  return request.makeupMethod === 'assignment' ? '과제 예정' : '보충 예정';
}
export function makeupRequestDescription(request: MakeupRequest) {
  const duration = formatMakeupDuration(request.durationHours ?? 1);
  if (request.settlement === 'waived') return `보충 시간 소멸 · ${duration}`;
  return request.makeupMethod === 'assignment'
    ? `과제 대체 · ${request.assignmentText || '과제 내용 미입력'} · ${duration}${request.assignmentDueDate ? ` · ${request.assignmentDueDate}까지` : ''}`
    : `보충 수업 · ${request.makeupDate || '날짜 미정'} ${request.makeupTime || ''} · ${duration}`.trim();
}
export function addHoursToTime(time: string, hours: number) {
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(time) || !Number.isFinite(hours) || hours < 0) return null;
  const [hour, minute] = time.split(':').map(Number);
  const total = hour * 60 + minute + Math.round(hours * 60);
  if (total > 24 * 60) return null;
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`;
}
