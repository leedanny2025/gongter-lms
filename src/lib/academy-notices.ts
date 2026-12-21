import { getLearningWeekRange, koreanDateStr } from './utils';
import { learningWeekLabel, reportMonthWeek } from './director-report-weeks';

export type NoticeKind = 'schedule' | 'daily' | 'weekly';
export type NoticeImage = { digest: string; fileName: string; size: number; mime: 'image/jpeg' };
export type AcademyNoticeInput = { kind: NoticeKind; title: string; content: string; startDate: string; endDate: string; week: string; startTime: string; endTime: string; published: boolean };
export type AcademyNotice = AcademyNoticeInput & { id: string; revision: number; createdAt: string; updatedAt: string; archived: boolean; images: NoticeImage[] };
export const NOTICE_IMAGE_LIMIT = 600 * 1024;
export const NOTICE_IMAGE_COUNT = 3;
export const noticeKindLabel: Record<NoticeKind, string> = { schedule: '학원 일정', daily: '일간 공지', weekly: '주간 공지' };
export const validNoticeId = (value: string) => /^n-[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/.test(value);
export const validNoticeMonth = (value: string) => /^20\d{2}-(0[1-9]|1[0-2])$/.test(value);
export function validNoticeDate(value: string) {
  if (!/^20\d{2}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}
export function addNoticeDays(date: string, days: number) {
  const result = new Date(`${date}T12:00:00Z`);
  result.setUTCDate(result.getUTCDate() + days);
  return result.toISOString().slice(0, 10);
}
export function noticeMonthRange(month: string) {
  if (!validNoticeMonth(month)) throw new Error('조회 월을 확인해 주세요.');
  const [year, number] = month.split('-').map(Number);
  return { start: `${month}-01`, end: new Date(Date.UTC(year, number, 0)).toISOString().slice(0, 10) };
}
export function noticeCalendarDays(month: string) {
  const { start } = noticeMonthRange(month);
  const offset = new Date(`${start}T12:00:00Z`).getUTCDay();
  return Array.from({ length: 42 }, (_, index) => addNoticeDays(start, index - offset));
}
export function parseAcademyNotice(raw: unknown, imageCount: number): AcademyNoticeInput {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new Error('입력 내용을 확인해 주세요.');
  const value = raw as Record<string, unknown>;
  const text = (key: string, max: number) => {
    const item = value[key] ?? '';
    if (typeof item !== 'string' || item.length > max) throw new Error('입력 길이를 확인해 주세요.');
    return item.trim();
  };
  const kind = value.kind as NoticeKind;
  if (!['schedule', 'daily', 'weekly'].includes(kind)) throw new Error('일정 또는 공지 종류를 선택해 주세요.');
  const title = text('title', 100), content = text('content', 4000);
  if (!title) throw new Error('제목을 입력해 주세요.');
  if (!Number.isInteger(imageCount) || imageCount < 0 || imageCount > NOTICE_IMAGE_COUNT) throw new Error('사진은 최대 3장까지 올릴 수 있습니다.');
  if (kind !== 'schedule' && !content && !imageCount) throw new Error('공지 내용이나 사진을 넣어 주세요.');
  let startDate = text('startDate', 10), endDate = text('endDate', 10) || startDate;
  const week = kind === 'weekly' ? text('week', 8) : '';
  if (kind === 'weekly') {
    reportMonthWeek(week);
    const range = getLearningWeekRange(week); startDate = range.start; endDate = range.end;
  } else if (kind === 'daily') endDate = startDate;
  if (!validNoticeDate(startDate) || !validNoticeDate(endDate) || endDate < startDate || endDate > addNoticeDays(startDate, 365)) throw new Error('날짜와 종료일을 확인해 주세요. 기간은 최대 1년입니다.');
  const startTime = kind === 'schedule' ? text('startTime', 5) : '', endTime = kind === 'schedule' ? text('endTime', 5) : '';
  if ([startTime, endTime].some(time => time && !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) || (endTime && !startTime) || (startDate === endDate && startTime && endTime && endTime <= startTime)) throw new Error('일정의 시작·종료 시간을 확인해 주세요.');
  if (typeof value.published !== 'boolean') throw new Error('게시 상태를 확인해 주세요.');
  return { kind, title, content, startDate, endDate, week, startTime, endTime, published: value.published };
}
export const noticeOverlaps = (entry: AcademyNoticeInput, start: string, end: string) => entry.startDate <= end && entry.endDate >= start;
export function studentNoticeVisible(entry: AcademyNotice, today = koreanDateStr()) {
  if (!entry.published || entry.archived) return false;
  return noticeOverlaps(entry, today, entry.kind === 'schedule' ? addNoticeDays(today, 7) : today);
}
export function studentNotices(entries: AcademyNotice[], today = koreanDateStr()) {
  const order = { daily: 0, weekly: 1, schedule: 2 };
  return entries.filter(entry => studentNoticeVisible(entry, today)).sort((a, b) => order[a.kind] - order[b.kind] || a.startDate.localeCompare(b.startDate) || a.startTime.localeCompare(b.startTime) || b.updatedAt.localeCompare(a.updatedAt));
}
export function noticePeriodLabel(entry: AcademyNoticeInput) {
  const dates = `${entry.startDate}${entry.endDate !== entry.startDate ? ` ~ ${entry.endDate}` : ''}`;
  return `${entry.kind === 'weekly' ? `${learningWeekLabel(entry.week)} · ` : ''}${dates}${entry.startTime ? ` · ${entry.startTime}${entry.endTime ? ` ~ ${entry.endTime}` : ''}` : ''}`;
}
export function noticeStateLabel(entry: AcademyNotice, today = koreanDateStr()) {
  return entry.archived ? '내린 공지' : !entry.published ? '임시저장' : entry.endDate < today ? '기간 지남' : entry.startDate > today ? '게시 예정' : '게시 중';
}
export const noticeReadKey = (studentId: string, entry: AcademyNotice) => `academy-notice:${studentId}:${entry.id}:${entry.revision}`;
