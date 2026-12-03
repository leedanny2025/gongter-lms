import * as XLSX from 'xlsx';
import { koreanHoliday } from './korean-holidays';
import { normalizeStudentName } from './student-name';
export { normalizeStudentName } from './student-name';

export type ProgressRow = { studentId: string; name: string; courseId: string; time: number; attendance: string; source: string; sourceStudentId?: string };
export type PlanDay = { date: string; kind: 'lesson' | 'test'; time: number; volume: number; makeupFor?: string };
export type HolidayDecision = { kind: 'class' | 'makeup' | 'closed'; makeupDate?: string };
export type Snapshot = { date: string; rows: ProgressRow[]; filename: string; unmatchedRows?: ProgressRow[]; scheduleDays?: number[] };
export type ManualPlan = { courseId: string; time: number; date: string };
export type RosterIdentity = { id: string; name: string };
export type ImportDecision = { kind: 'match'; studentId: string } | { kind: 'skip' };
export type ProgressData = { plan?: Snapshot; actual?: Snapshot; planHistory: Snapshot[]; actualHistory: Snapshot[]; manualPlans: Record<string, ManualPlan>; weekdays: number[]; studentWeekdays: Record<string, number[]>; holidayDecisions: Record<string, HolidayDecision>; textbook: TextbookEntry[]; tests: VolumeTestEntry[] };
export type TextbookEntry = { studentId: string; courseId: string; volume: number; targetDate: string; completedDate?: string };
export type VolumeTestEntry = { studentId: string; courseId: string; volume: number; testDate: string; computerScore: number | null; paperScore: number | null };

export const PROGRESS_KEY = 'gongter-lms-progress-v1';
export const DEFAULT_WEEKDAYS = [1, 3, 5];
export const VOLUME_ENDS = [12, 24, 35];
export const emptyProgress = (): ProgressData => ({ weekdays: DEFAULT_WEEKDAYS, studentWeekdays: {}, holidayDecisions: {}, planHistory: [], actualHistory: [], manualPlans: {}, textbook: [], tests: [] });

export function exactProgressStudent(row: ProgressRow, roster: RosterIdentity[]): RosterIdentity | null {
  const byId = roster.filter(student => student.id === row.studentId);
  if (byId.length === 1) return byId[0];
  const name = normalizeStudentName(row.name);
  if (!name) return null;
  const byName = roster.filter(student => normalizeStudentName(student.name) === name);
  return byName.length === 1 ? byName[0] : null;
}

function nameDistance(left: string, right: string): number {
  const previous = Array.from({ length: right.length + 1 }, (_, index) => index);
  for (let i = 1; i <= left.length; i++) {
    const current = [i];
    for (let j = 1; j <= right.length; j++) {
      current[j] = Math.min(current[j - 1] + 1, previous[j] + 1, previous[j - 1] + (left[i - 1] === right[j - 1] ? 0 : 1));
    }
    previous.splice(0, previous.length, ...current);
  }
  return previous[right.length];
}

export function suggestProgressStudents(name: string, roster: RosterIdentity[]): RosterIdentity[] {
  const full = normalizeStudentName(name);
  const base = normalizeStudentName(name.replace(/\s*[（(].*?[）)]/g, ''));
  if (!base) return [];
  return roster.map(student => {
    const candidate = normalizeStudentName(student.name);
    const distance = Math.min(nameDistance(base, candidate), nameDistance(full, candidate));
    const score = distance / Math.max(base.length, candidate.length, 1);
    return { student, score };
  }).filter(item => item.score <= 0.5)
    .sort((a, b) => a.score - b.score || a.student.name.localeCompare(b.student.name, 'ko'))
    .slice(0, 3).map(item => item.student);
}

export function resolveImportRows(rows: ProgressRow[], roster: RosterIdentity[], decisions: Record<string, ImportDecision>) {
  const matchedRows: ProgressRow[] = [];
  const skippedRows: ProgressRow[] = [];
  const pendingRows: ProgressRow[] = [];
  const usedStudents = new Set<string>();
  const exactOwners = new Map<string, string>();
  for (const row of rows) {
    if (decisions[row.studentId]) continue;
    const student = exactProgressStudent(row, roster);
    if (student && !exactOwners.has(student.id)) exactOwners.set(student.id, row.studentId);
  }
  for (const row of rows) {
    const decision = decisions[row.studentId];
    if (decision?.kind === 'skip') { skippedRows.push(row); continue; }
    const student = decision?.kind === 'match'
      ? roster.find(person => person.id === decision.studentId)
      : exactProgressStudent(row, roster);
    if (!student || usedStudents.has(student.id) || (exactOwners.has(student.id) && exactOwners.get(student.id) !== row.studentId)) { pendingRows.push(row); continue; }
    usedStudents.add(student.id);
    matchedRows.push({ ...row, studentId: student.id, name: student.name, sourceStudentId: row.studentId });
  }
  return { matchedRows, skippedRows, pendingRows };
}

// Excel IDs differ from LMS IDs. Match by ID first, or a name unique in both sources.
export function matchSnapshotRow(student: RosterIdentity, roster: RosterIdentity[], snapshot?: Snapshot): ProgressRow | null {
  if (!snapshot) return null;
  const byId = snapshot.rows.find(row => row.studentId === student.id);
  if (byId) return byId;
  const name = normalizeStudentName(student.name);
  if (roster.filter(person => normalizeStudentName(person.name) === name).length !== 1) return null;
  const matches = snapshot.rows.filter(row => normalizeStudentName(row.name) === name);
  return matches.length === 1 ? matches[0] : null;
}

export function volumeFor(time: number) { return time <= 12 ? 1 : time <= 24 ? 2 : 3; }
export function labelFor(row: ProgressRow) { return `${row.courseId} · TIME ${String(row.time).padStart(2, '0')} · Vol ${volumeFor(row.time)}`; }
export function validDate(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const [year, month, day] = value.split('-').map(Number);
  const parsed = new Date(year, month - 1, day, 12);
  return parsed.getFullYear() === year && parsed.getMonth() === month - 1 && parsed.getDate() === day;
}

function parseDateValue(value: unknown): string | null {
  if (typeof value === 'number') {
    const parsed = XLSX.SSF.parse_date_code(value);
    const date = parsed && `${parsed.y}-${String(parsed.m).padStart(2, '0')}-${String(parsed.d).padStart(2, '0')}`;
    return date && validDate(date) ? date : null;
  }
  const text = String(value ?? '').trim();
  const match = text.match(/^(20\d{2})[.\-/년\s]+(\d{1,2})[.\-/월\s]+(\d{1,2})일?\.?$/);
  if (match) {
    const date = `${match[1]}-${match[2].padStart(2, '0')}-${match[3].padStart(2, '0')}`;
    return validDate(date) ? date : null;
  }
  const compact = text.match(/^(20\d{2})(\d{2})(\d{2})$/);
  if (compact) {
    const date = `${compact[1]}-${compact[2]}-${compact[3]}`;
    return validDate(date) ? date : null;
  }
  return null;
}

export function dateFromProgressFilename(filename: string): string | null {
  const name = filename.replace(/\.(xls|xlsx|csv)$/i, '');
  const match = name.match(/(?:^|\D)(20\d{2}|\d{2})(\d{2})(\d{2})(?=\D|$)/);
  if (!match) return null;
  const year = match[1].length === 2 ? `20${match[1]}` : match[1];
  const date = `${year}-${match[2]}-${match[3]}`;
  return validDate(date) ? date : null;
}

export function parseProgressWorkbook(buffer: ArrayBuffer, filename = ''): { rows: ProgressRow[]; warnings: string[]; date: string | null; dateSource: 'sheet' | 'filename' | null } {
  const book = XLSX.read(buffer, { type: 'array', cellDates: false });
  const sheet = book.Sheets[book.SheetNames[0]];
  if (!sheet) throw new Error('읽을 수 있는 시트가 없습니다.');
  const data = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  if (!data.length) throw new Error('데이터가 없습니다.');
  const headers = Object.keys(data[0]);
  const find = (...names: string[]) => headers.find(h => names.includes(h.trim())) || '';
  const idCol = find('원생ID', '학생ID', 'student_id');
  const nameCol = find('원생명', '학생명', '이름');
  const levelCol = find('현재레벨', '단계', 'course_id');
  const timeCol = find('현재타임', '진도', 'lesson_id');
  const attendanceCol = find('출석');
  const dateCol = find('기준일', '작성일', '등록일', '일자', '날짜', '조회일');
  if (!idCol || !levelCol || !timeCol) throw new Error('원생ID·현재레벨·현재타임 열이 필요합니다.');
  const rows: ProgressRow[] = [];
  const warnings: string[] = [];
  const seen = new Set<string>();
  data.forEach((raw, index) => {
    const studentId = String(raw[idCol] ?? '').trim();
    const name = String(raw[nameCol] ?? '').trim();
    const level = String(raw[levelCol] ?? '').trim().toUpperCase();
    const timeText = String(raw[timeCol] ?? '').trim();
    const courseId = level.match(/\b(?:GK|GR)\d{3}\b/)?.[0] || '';
    const time = Number(timeText.match(/(?:TIME\s*)?(\d{1,2})\b/i)?.[1] ?? NaN);
    if (!studentId && !courseId && !timeText) return;
    if (!timeText) { warnings.push(`${index + 2}행: 현재타임이 비어 있어 제외했습니다.`); return; }
    if (!studentId || !courseId || !Number.isInteger(time) || time < 1 || time > 36) {
      warnings.push(`${index + 2}행: 학생 ID·단계·TIME 중 확인이 필요한 값이 있어 제외했습니다.`);
      return;
    }
    if (seen.has(studentId)) { warnings.push(`${index + 2}행: 중복 학생 ID를 제외했습니다.`); return; }
    seen.add(studentId);
    if (time > 35) warnings.push(`${index + 2}행: TIME ${time}은 이번 Vol 1~3 계획 범위(01~35) 밖입니다.`);
    rows.push({ studentId, name, courseId, time, attendance: String(raw[attendanceCol] ?? '').trim(), source: level });
  });
  if (!rows.length) throw new Error('유효한 학생 진도 행이 없습니다.');
  const sheetDates = dateCol ? [...new Set(data.map(raw => parseDateValue(raw[dateCol])).filter((value): value is string => Boolean(value)))] : [];
  if (sheetDates.length > 1) warnings.push('엑셀 날짜 열에 서로 다른 날짜가 있습니다. 기준일을 직접 확인해 주세요.');
  const sheetDate = sheetDates.length === 1 ? sheetDates[0] : null;
  const filenameDate = dateFromProgressFilename(filename);
  return { rows, warnings, date: sheetDate ?? filenameDate, dateSource: sheetDate ? 'sheet' : filenameDate ? 'filename' : null };
}

function addDay(date: string, count = 1) {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() + count);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export function makeupCandidates(holidayDate: string): string[] {
  if (!validDate(holidayDate) || !koreanHoliday(holidayDate)) return [];
  const weekStart = addDay(holidayDate, -((new Date(`${holidayDate}T12:00:00`).getDay() + 6) % 7));
  const candidates: string[] = [];
  for (let offset = 0; offset < 6; offset++) {
    const date = addDay(weekStart, offset);
    if (date !== holidayDate && !koreanHoliday(date)) candidates.push(date);
  }
  return candidates;
}

export function makeMonthlyPlan(startDate: string, startTime: number, weekdays: number[], holidayDecisions: Record<string, HolidayDecision> = {}): PlanDay[] {
  if (!validDate(startDate) || !weekdays.length || startTime < 1 || startTime > 36) return [];
  const endDate = getPlanCoverageEnd(startDate.slice(0, 7));
  const result: PlanDay[] = [];
  let nextTime = startTime;
  let testVolume = 0;
  const makeupByDate = new Map<string, string[]>();
  for (const [holidayDate, decision] of Object.entries(holidayDecisions)) {
    if (decision.kind !== 'makeup' || !decision.makeupDate || holidayDate < startDate || holidayDate > endDate) continue;
    if (!weekdays.includes(new Date(`${holidayDate}T12:00:00`).getDay()) || !makeupCandidates(holidayDate).includes(decision.makeupDate)) continue;
    if (decision.makeupDate < startDate || decision.makeupDate > endDate) continue;
    makeupByDate.set(decision.makeupDate, [...(makeupByDate.get(decision.makeupDate) ?? []), holidayDate]);
  }
  for (let day = startDate; day <= endDate; day = addDay(day)) {
    const decision = holidayDecisions[day];
    const regularClass = weekdays.includes(new Date(`${day}T12:00:00`).getDay()) && decision?.kind !== 'closed' && (!koreanHoliday(day) || decision?.kind === 'class');
    const slots = [...(regularClass ? [undefined] : []), ...(makeupByDate.get(day) ?? [])];
    for (const makeupFor of slots) {
      if (testVolume && VOLUME_ENDS[testVolume - 1] === nextTime - 1) {
        result.push({ date: day, kind: 'test', time: nextTime - 1, volume: testVolume, makeupFor });
        testVolume = 0;
        continue;
      }
      if (nextTime > 35) return result;
      const volume = volumeFor(nextTime);
      result.push({ date: day, kind: 'lesson', time: nextTime, volume, makeupFor });
      if (VOLUME_ENDS.includes(nextTime)) testVolume = volume;
      nextTime++;
    }
  }
  return result;
}

export function getCalendarWeeks(month: string, includeNextWeek = false) {
  if (!/^\d{4}-\d{2}$/.test(month)) return [];
  const [year, number] = month.split('-').map(Number);
  if (number < 1 || number > 12) return [];
  const first = new Date(year, number - 1, 1, 12);
  const last = new Date(year, number, 0, 12);
  first.setDate(first.getDate() - ((first.getDay() + 6) % 7));
  const weeks: { start: string; end: string; label: string }[] = [];
  for (let day = localDate(first), index = 1; day <= localDate(last); day = addDay(day, 7), index++) {
    weeks.push({ start: day, end: addDay(day, 6), label: `${index}주` });
  }
  if (includeNextWeek && weeks.length) {
    const start = addDay(weeks[weeks.length - 1].start, 7);
    weeks.push({ start, end: addDay(start, 6), label: `${weeks.length + 1}주 · 다음 달` });
  }
  return weeks;
}

export function getPlanCoverageEnd(month: string) {
  return getCalendarWeeks(month, true).at(-1)?.end ?? '';
}

export function getMonthStudyWeeks(month: string, weekdays = DEFAULT_WEEKDAYS, includeNextWeek = false, extraDates: string[] = []) {
  return getCalendarWeeks(month, includeNextWeek).map(week => {
    const dates: string[] = [];
    for (let date = week.start; date <= week.end; date = addDay(date)) {
      if (date >= `${month}-01` && (includeNextWeek || date.startsWith(month)) && (weekdays.includes(new Date(`${date}T12:00:00`).getDay()) || extraDates.includes(date))) dates.push(date);
    }
    return { ...week, dates };
  }).filter(week => week.dates.length > 0);
}

export function actualSnapshotForStudyDate(snapshots: Snapshot[], studyDate: string, month: string, holidayDecisions: Record<string, HolidayDecision> = {}, extraDates: string[] = []): Snapshot | null {
  const week = getCalendarWeeks(month, true).find(item => studyDate >= item.start && studyDate <= item.end);
  if (!week) return null;
  const makeupDates = Object.values(holidayDecisions).filter(decision => decision.kind === 'makeup' && decision.makeupDate).map(decision => decision.makeupDate!);
  const studyDates = (getMonthStudyWeeks(month, DEFAULT_WEEKDAYS, true, [...extraDates, ...makeupDates]).find(item => item.start === week.start)?.dates ?? []).filter(date => !koreanHoliday(date) || holidayDecisions[date]?.kind === 'class');
  const matching = snapshots.filter(snapshot => {
    if (snapshot.date < `${month}-01` || snapshot.date < week.start || snapshot.date > week.end) return false;
    const assignedDate = [...studyDates].reverse().find(date => date <= snapshot.date) ?? studyDates[0];
    return assignedDate === studyDate;
  });
  return matching.sort((a, b) => b.date.localeCompare(a.date))[0] ?? null;
}

function localDate(date: Date) {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function expectedTimeOn(plan: Snapshot | undefined, studentId: string, weekdays: number[], date: string, holidayDecisions: Record<string, HolidayDecision> = {}) {
  const base = plan?.rows.find(r => r.studentId === studentId);
  if (!base || !plan || date < plan.date || date > getPlanCoverageEnd(plan.date.slice(0, 7))) return null;
  const timeline = makeMonthlyPlan(plan.date, base.time, weekdays, holidayDecisions);
  const reached = timeline.filter(item => item.date <= date && item.kind === 'lesson');
  return reached.length ? reached[reached.length - 1].time : base.time;
}

export function loadProgress(): ProgressData {
  if (typeof window === 'undefined') return emptyProgress();
  try {
    const parsed = JSON.parse(localStorage.getItem(PROGRESS_KEY) || 'null') as ProgressData | null;
    return parsed && Array.isArray(parsed.weekdays) && Array.isArray(parsed.textbook)
      ? { ...emptyProgress(), ...parsed, planHistory: parsed.planHistory || (parsed.plan ? [parsed.plan] : []), actualHistory: parsed.actualHistory || (parsed.actual ? [parsed.actual] : []), manualPlans: parsed.manualPlans || {}, studentWeekdays: parsed.studentWeekdays || {}, holidayDecisions: parsed.holidayDecisions || {}, tests: parsed.tests || [] } : emptyProgress();
  } catch { return emptyProgress(); }
}

export function saveProgress(value: ProgressData) {
  localStorage.setItem(PROGRESS_KEY, JSON.stringify(value));
  window.dispatchEvent(new Event('gongter-progress-updated'));
}
