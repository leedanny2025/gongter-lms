'use client';

import { useEffect, useState } from 'react';
import { emptyProgress, expectedTimeOn, getMonthStudyWeeks, getPlanCoverageEnd, labelFor, loadProgress, makeMonthlyPlan, makeupCandidates, matchSnapshotRow, parseProgressWorkbook, resolveImportRows, saveProgress, suggestProgressStudents, validDate, type HolidayDecision, type ImportDecision, type ManualPlan, type ProgressData, type ProgressRow, type RosterIdentity, type Snapshot } from '@/lib/course-progress';
import { hasKoreanHolidayYear, koreanHoliday, koreanHolidaysBetween } from '@/lib/korean-holidays';
import { numberedScheduleDays, resolveScheduleDays } from '@/lib/schedule-days';
import { useStore } from '@/lib/store';
import { isCourseProgressRecord, volumeForTime, type CourseProgressRecord } from '@/lib/course-progress-record';
import { progressAtRecordDate, textbookDifference } from '@/lib/course-progress-overview';
import type { Student } from '@/lib/types';
import { koreanDateStr } from '@/lib/utils';
import ProgressApproval from './ProgressApproval';
import styles from './progress-board.module.css';

type Mode = 'plan' | 'actual';
type Filter = 'all' | 'unplanned' | 'on-track' | 'delayed' | 'ahead' | 'review';
type RosterStudent = Pick<Student, 'id' | 'name' | 'classGroup' | 'scheduleDays' | 'scheduleTimes' | 'scheduleTime'>;
type StudentCard = { id: string; name: string; group: string; isTest: boolean; plan: ProgressRow | null; actual: ProgressRow | null; actualDate: string; startDate: string; planSource: 'manual' | 'excel' | 'none'; weekdays: number[]; schedule: { day: string; time: string }[]; weekdaySource: 'local' | 'lms' | 'fallback'; status: string };
const weekDays = [{ n: 1, key: 'mon', label: '월' }, { n: 2, key: 'tue', label: '화' }, { n: 3, key: 'wed', label: '수' }, { n: 4, key: 'thu', label: '목' }, { n: 5, key: 'fri', label: '금' }, { n: 6, key: 'sat', label: '토' }, { n: 0, key: 'sun', label: '일' }];
const today = () => koreanDateStr();
const courseOptions = ['GK001', 'GK002', 'GK003', 'GK004', 'GR101', 'GR102', 'GR103', 'GR201'];
const summaryFilters = [
  { key: 'all', label: '전체 학생' },
  { key: 'plan-gap', label: '예정과 차이' },
  { key: 'book-gap', label: '컴퓨터·교재 차이' },
  { key: 'review', label: '확인 필요' },
] as const;
type SummaryFilter = typeof summaryFilters[number]['key'];

const formatTime = (time: number) => `TIME ${String(time).padStart(2, '0')}`;

function plannedTime(card: Pick<StudentCard, 'id' | 'plan' | 'startDate'>, weekdays: number[], date: string, holidayDecisions: Record<string, HolidayDecision>) {
  if (!card.plan || !card.startDate) return null;
  const snapshot: Snapshot = { date: card.startDate, filename: '', rows: [{ ...card.plan, studentId: card.id }] };
  return expectedTimeOn(snapshot, card.id, weekdays, date, holidayDecisions);
}

function classify(plan: ProgressRow | null, actual: ProgressRow | null, startDate: string, date: string, weekdays: number[], holidayDecisions: Record<string, HolidayDecision>) {
  if (!plan) return '계획 미등록';
  if (!actual) return '실제 진도 대기';
  const expected = plannedTime({ id: plan.studentId, plan, startDate }, weekdays, date, holidayDecisions);
  if (expected === null) return '계획 기준일 확인';
  if (plan.courseId !== actual.courseId) return '단계 확인';
  if (actual.time > 35) return '범위 확인';
  return actual.time === expected ? '계획대로' : actual.time < expected ? `${expected - actual.time} TIME 지연` : `${actual.time - expected} TIME 앞섬`;
}

function StudentDetail({ card, data, bookRecord, onSaveManual, onClearManual, onToggleDay, onResetDays }: {
  card: StudentCard;
  data: ProgressData;
  bookRecord: CourseProgressRecord | null;
  onSaveManual: (id: string, plan: ManualPlan) => void;
  onClearManual: (id: string) => void;
  onToggleDay: (id: string, day: number, current: number[]) => void;
  onResetDays: (id: string, inheritedId?: string) => void;
}) {
  const weekdays = card.weekdays;
  const timeline = card.plan && card.startDate ? makeMonthlyPlan(card.startDate, card.plan.time, weekdays, data.holidayDecisions) : [];
  const expected = plannedTime(card, weekdays, card.actualDate || today(), data.holidayDecisions);
  const textbook = data.textbook.filter(entry => entry.studentId === card.id);
  const tests = data.tests.filter(entry => entry.studentId === card.id);
  const [formError, setFormError] = useState('');
  function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const courseId = String(form.get('course') || '').trim().toUpperCase();
    const time = Number(form.get('time'));
    const date = String(form.get('date') || '');
    if (!/^(GK|GR)\d{3}$/.test(courseId) || !Number.isInteger(time) || time < 1 || time > 35 || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      setFormError('단계, TIME 01–35, 기준일을 확인하세요.'); return;
    }
    setFormError(''); onSaveManual(card.id, { courseId, time, date });
  }
  return <div className={styles.detail} id="student-progress-detail" tabIndex={-1}>
    <div className={styles.detailHeader}><div><span className={styles.eyebrow}>{card.group || 'LMS STUDENT'}</span><h3>{card.name}</h3></div><span className={styles.statusBadge} data-status={card.status}>{card.status}</span></div>
    <p>{card.plan ? `${labelFor(card.plan)} · ${card.planSource === 'manual' ? '수동 계획' : '엑셀 계획'}` : '컴퓨터 진도 계획이 아직 없습니다.'}</p>
    <div className={styles.metrics}><div><span>계획 시작 TIME</span><b>{card.plan?.time ?? '—'}</b></div><div><span>예정 TIME</span><b>{expected ?? '—'}</b></div><div><span>실제 TIME</span><b>{card.actual?.time ?? '—'}</b></div></div>
    <h4>단계·진도 등록</h4><p className={styles.muted}>이 학생만 수정하는 로컬 초안입니다. 엑셀 계획보다 우선 표시합니다.</p>
    <form className={styles.manualForm} onSubmit={submit} key={`${card.id}-${card.plan?.courseId}-${card.plan?.time}-${card.startDate}`}>
      <label>단계<select name="course" defaultValue={card.plan?.courseId || 'GK003'}>{courseOptions.map(course => <option key={course}>{course}</option>)}</select></label>
      <label>첫 예정 TIME<input name="time" type="number" min="1" max="35" inputMode="numeric" defaultValue={card.plan?.time || 3} /></label>
      <label>계획 기준일<input name="date" type="date" defaultValue={card.startDate || today()} /></label>
      <button type="submit" className={styles.primary}>이 학생 계획 저장</button>
    </form>
    {formError && <p role="alert" className={styles.error}>{formError}</p>}
    {card.planSource === 'manual' && <button className={styles.subtleButton} type="button" onClick={() => onClearManual(card.id)}>수동 계획 해제 · 엑셀 계획 보기</button>}
    <h4>주간 출석 예정 요일 ({weekdays.length}일)</h4><p className={styles.scheduleSource}>{card.weekdaySource === 'lms' ? 'LMS 학생 기본 정보와 연동 중' : card.weekdaySource === 'local' ? '이 화면에서 변경한 로컬 요일 적용 중' : '기본 정보에 요일이 없어 공통 기본값 적용 중'}</p><div className={styles.days}>{weekDays.map(day => <button key={day.n} type="button" className={weekdays.includes(day.n) ? styles.dayOn : ''} onClick={() => onToggleDay(card.id, day.n, weekdays)} aria-pressed={weekdays.includes(day.n)}>{day.label}</button>)}</div>{card.weekdaySource === 'local' && !card.isTest && <button className={styles.subtleButton} type="button" onClick={() => onResetDays(card.id, card.plan?.studentId)}>LMS 기본 정보 요일로 되돌리기</button>}
    <p className={styles.muted}>이곳에서 진도 계획의 요일을 조정할 수 있습니다. 기본 수업 시간은 <a href="/admin/students">학생 정보</a>에서 수정하세요.</p>
    <h4>월간 컴퓨터 진도 · 다음 달 첫 주까지</h4>{timeline.length ? <div className={styles.timeline}>{timeline.map((item, index) => <div key={`${item.date}-${index}`}><time>{item.date}</time><span>{item.makeupFor && '보충 · '}{item.kind === 'test' ? `Vol ${item.volume} 컴퓨터 + 종이 테스트` : `Vol ${item.volume} · TIME ${String(item.time).padStart(2,'0')}`}</span></div>)}</div> : <p className={styles.muted}>단계와 TIME을 등록하면 월간 일정이 표시됩니다.</p>}
    <h4>책 진도 · 시험 기록</h4>{bookRecord && <div className={styles.studentEntries}><div><strong>선생님 확인 완료</strong> · 책 {bookRecord.bookCourseId || bookRecord.courseId} Vol {volumeForTime(bookRecord.bookTime!)} · TIME {String(bookRecord.bookTime).padStart(2, '0')} · {bookRecord.date}</div></div>}{!textbook.length && !tests.length && !bookRecord ? <p className={styles.muted}>아직 입력된 책 진도나 시험 기록이 없습니다.</p> : <div className={styles.studentEntries}>{textbook.map(entry => <div key={`book-${entry.courseId}-${entry.volume}`}>{entry.courseId} Vol {entry.volume} 교재 · 예정 {entry.targetDate} · {entry.completedDate ? `완료 ${entry.completedDate}` : '미완료'}</div>)}{tests.map(entry => <div key={`test-${entry.courseId}-${entry.volume}`}>{entry.courseId} Vol {entry.volume} · {entry.testDate} · 컴퓨터 {entry.computerScore ?? '—'}점 / 종이 {entry.paperScore ?? '—'}점 <em>학생 입력 · 미확인</em></div>)}</div>}
  </div>;
}

function HolidaySettings({ holidays, cards, decisions, onChange }: {
  holidays: { date: string; name: string }[];
  cards: StudentCard[];
  decisions: Record<string, HolidayDecision>;
  onChange: (date: string, decision: HolidayDecision | null) => void;
}) {
  if (!holidays.length) return null;
  return <div className={styles.holidaySettings}>
    <div><h3>공휴일 수업 설정</h3><p>기본값은 휴강·소멸입니다. 보충을 선택하면 같은 주에 추가 수업을 배정합니다. 변경하면 아래 표에 바로 반영됩니다.</p></div>
    <div className={styles.holidayRows}>{holidays.map(holiday => {
      const decision = decisions[holiday.date];
      const holidayWeekday = new Date(`${holiday.date}T12:00:00`).getDay();
      const affectedCards = cards.filter(card => card.weekdays.includes(holidayWeekday));
      const occupiedDays = new Set(affectedCards.flatMap(card => card.weekdays));
      const taken = new Set(Object.entries(decisions).filter(([date, item]) => date !== holiday.date && item.kind === 'makeup').map(([, item]) => item.makeupDate));
      const candidates = makeupCandidates(holiday.date).filter(date => !taken.has(date) && !occupiedDays.has(new Date(`${date}T12:00:00`).getDay())).sort((left, right) => {
        const score = (date: string) => date > holiday.date ? 0 : 1;
        return score(left) - score(right) || left.localeCompare(right);
      });
      return <div className={styles.holidayRow} key={holiday.date}>
        <div><strong>{holiday.date.slice(5)} · {holiday.name}</strong><small>{affectedCards.length ? `해당 요일 수업 학생 ${affectedCards.length}명` : '현재 해당 요일 수업 학생 없음'}</small></div>
        <label>운영 방식<select aria-label={`${holiday.date} 운영 방식`} value={decision?.kind ?? 'skip'} onChange={event => {
          const kind = event.target.value;
          onChange(holiday.date, kind === 'class' ? { kind: 'class' } : kind === 'makeup' && candidates.length ? { kind: 'makeup', makeupDate: candidates[0] } : null);
        }}><option value="skip">휴강 · 소멸</option><option value="class">공휴일에도 수업</option><option value="makeup" disabled={!candidates.length || !affectedCards.length}>휴강 · 그 주 보충</option></select></label>
        {decision?.kind === 'makeup' && <label>보충 날짜<select aria-label={`${holiday.date} 보충 날짜`} value={decision.makeupDate && candidates.includes(decision.makeupDate) ? decision.makeupDate : candidates[0] ?? ''} onChange={event => onChange(holiday.date, { kind: 'makeup', makeupDate: event.target.value })}>{candidates.map(date => <option key={date} value={date}>{date.slice(5)} {weekDays.find(day => day.n === new Date(`${date}T12:00:00`).getDay())?.label}</option>)}</select></label>}
        <span className={styles.holidayEffect}>{decision?.kind === 'class' ? '기존 수업 유지' : decision?.kind === 'makeup' ? `${decision.makeupDate?.slice(5)} 보충 · 주간 진도 유지` : '그 주 1회 감소 · 이후 TIME 순연'}</span>
      </div>;
    })}</div>
  </div>;
}

function MonthlyProgressTable({ cards, data, approvedRecords, month, onMonthChange, onSelect, onHolidayDecision }: {
  cards: StudentCard[];
  data: ProgressData;
  approvedRecords: CourseProgressRecord[];
  month: string;
  onMonthChange: (month: string) => void;
  onSelect: (id: string) => void;
  onHolidayDecision: (date: string, decision: HolidayDecision | null) => void;
}) {
  const [view, setView] = useState<'overview' | 'calendar'>('overview');
  const [summaryFilter, setSummaryFilter] = useState<SummaryFilter>('all');
  const [search, setSearch] = useState('');
  const [dayFilter, setDayFilter] = useState('');
  const endDate = getPlanCoverageEnd(month);
  const currentDate = today();
  const publicHolidays = koreanHolidaysBetween(`${month}-01`, endDate);
  const makeupDates = Object.entries(data.holidayDecisions).filter(([holidayDate, decision]) =>
    decision.kind === 'makeup' && decision.makeupDate && makeupCandidates(holidayDate).includes(decision.makeupDate) && decision.makeupDate >= `${month}-01` && decision.makeupDate <= endDate
    && cards.some(card => card.weekdays.includes(new Date(`${holidayDate}T12:00:00`).getDay()))
  ).map(([, decision]) => decision.makeupDate!);
  const previous = new Date(`${month}-01T12:00:00`);
  previous.setMonth(previous.getMonth() - 1);
  const previousMonth = `${previous.getFullYear()}-${String(previous.getMonth() + 1).padStart(2, '0')}`;
  const planSnapshots = [...(data.plan ? [data.plan] : []), ...data.planHistory];
  const planSnapshot = planSnapshots.filter(snapshot => snapshot.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date))[0]
    ?? planSnapshots.filter(snapshot => snapshot.date.startsWith(previousMonth) && getPlanCoverageEnd(previousMonth) >= `${month}-01`).sort((a, b) => b.date.localeCompare(a.date))[0];
  const actualSnapshots = [...data.actualHistory, ...(data.actual ? [data.actual] : [])]
    .filter((snapshot, index, all) => snapshot.date >= `${month}-01` && snapshot.date <= endDate && all.findLastIndex(item => item.date === snapshot.date) === index);
  const sortedApprovals = approvedRecords.filter(record => record.date <= currentDate).sort((a, b) => b.date.localeCompare(a.date)
    || (b.confirmedAt ?? b.submittedAt ?? '').localeCompare(a.confirmedAt ?? a.submittedAt ?? ''));
  const scheduledDays = [...new Set(cards.length ? cards.flatMap(card => card.weekdays) : data.weekdays)];
  const extraDates = [...makeupDates, ...actualSnapshots.map(snapshot => snapshot.date), ...sortedApprovals.map(record => record.date)];
  const weeks = getMonthStudyWeeks(month, scheduledDays, true, extraDates);
  const toActual = (record: CourseProgressRecord): ProgressRow => ({
    studentId: record.studentId, name: record.studentName, courseId: record.courseId, time: record.time, attendance: '', source: '교사 승인',
  });
  const identities = cards.map(card => ({ id: card.id, name: card.name }));
  const studyDates = weeks.flatMap(week => week.dates);
  const holidays = studyDates.filter(date => koreanHoliday(date) && data.holidayDecisions[date]?.kind !== 'class');
  const classesOnHolidays = studyDates.filter(date => koreanHoliday(date) && data.holidayDecisions[date]?.kind === 'class');
  const uncoveredYears = [...new Set(studyDates.map(date => date.slice(0, 4)))].filter(year => !hasKoreanHolidayYear(year));
  const monthPlans = cards.map(card => {
    const manual = data.manualPlans[card.id];
    const manualInMonth = Boolean(manual && manual.date.slice(0, 7) <= month && getPlanCoverageEnd(manual.date.slice(0, 7)) >= `${month}-01`);
    const excelPlan = matchSnapshotRow(card, identities, planSnapshot);
    const plan = manualInMonth ? card.plan : excelPlan;
    const startDate = manualInMonth ? manual.date : excelPlan ? planSnapshot?.date ?? '' : '';
    const timeline = plan && startDate ? makeMonthlyPlan(startDate, plan.time, card.weekdays, data.holidayDecisions) : [];
    return { card, plan, startDate, timeline };
  });
  const plannedCount = monthPlans.filter(({ plan }) => plan).length;
  const inReportMonth = (date: string) => date.startsWith(`${month}-`) && date <= currentDate;
  const snapshotsForOverview = actualSnapshots
    .filter(snapshot => inReportMonth(snapshot.date))
    .sort((a, b) => b.date.localeCompare(a.date));
  const reportDate = month < currentDate.slice(0, 7) ? `${month}-31` : month === currentDate.slice(0, 7) ? currentDate : '';
  const overview = monthPlans.map(({ card, plan, startDate, timeline }) => {
    let actual: ProgressRow | null = null;
    let actualDate = '';
    for (const snapshot of snapshotsForOverview) {
      actual = matchSnapshotRow(card, identities, snapshot);
      if (actual) { actualDate = snapshot.date; break; }
    }
    const approved = sortedApprovals.find(record => record.studentId === card.id && inReportMonth(record.date));
    if (approved && approved.date >= actualDate) {
      actual = toActual(approved);
      actualDate = approved.date;
    }
    const book = sortedApprovals.find(record => record.studentId === card.id && record.bookTime != null && inReportMonth(record.date));
    const bookGap = textbookDifference(actual, book?.bookTime != null ? { courseId: book.bookCourseId || book.courseId, time: book.bookTime } : null);
    const comparedDate = actualDate || reportDate;
    const applicableTimeline = startDate && comparedDate <= getPlanCoverageEnd(startDate.slice(0, 7)) ? timeline : [];
    return { card, plan, actual, actualDate, book, bookGap, ...progressAtRecordDate(plan, applicableTimeline, actual, comparedDate) };
  });
  const priority = { delayed: 0, ahead: 1, review: 2, 'on-track': 3 };
  const searchTerm = search.trim().toLowerCase();
  const scopedRows = overview.filter(({ card, plan, actual }) =>
    (!dayFilter || card.weekdays.includes(Number(dayFilter)))
    && `${card.name} ${card.group} ${plan?.courseId ?? ''} ${actual?.courseId ?? ''}`.toLowerCase().includes(searchTerm));
  function matchesStatus(row: typeof overview[number], key: SummaryFilter) {
    if (key === 'all') return true;
    if (key === 'book-gap') return Boolean(row.bookGap);
    if (key === 'plan-gap') return row.status === 'delayed' || row.status === 'ahead' || row.label === '예정과 단계 다름';
    return row.status === 'review';
  }
  const visibleRows = scopedRows.filter(row => matchesStatus(row, summaryFilter))
    .sort((a, b) => (a.bookGap ? Math.min(priority[a.status], 1) : priority[a.status])
      - (b.bookGap ? Math.min(priority[b.status], 1) : priority[b.status]) || a.card.name.localeCompare(b.card.name, 'ko'));

  return <section className={`${styles.card} ${styles.statusPanel}`} aria-label="월간 진도표">
    <div className={styles.sectionHead}>
      <div><h2>월간 진도표</h2><p>학생별 최신 기록과 그날의 예정 진도를 비교합니다.</p></div>
      <div className={styles.statusActions}>
        <label className={styles.monthPicker}>표시 월 <input aria-label="진도표 표시 월" type="month" value={month} onChange={event => { if (event.target.value) onMonthChange(event.target.value); }} /></label>
        <a className={styles.uploadLink} href="#progress-upload">진도 엑셀 올리기</a>
      </div>
    </div>
    <div className={styles.viewSwitch} role="group" aria-label="진도표 보기">
      <button type="button" aria-pressed={view === 'overview'} onClick={() => setView('overview')}>학생별 현황</button>
      <button type="button" aria-pressed={view === 'calendar'} onClick={() => setView('calendar')}>날짜별 상세</button>
    </div>
    {view === 'overview' ? <>
      <div className={styles.statusTotals} role="group" aria-label="진도 상태 필터">
        {summaryFilters.map(({ key, label }) => <button type="button" key={key} data-tone={key} aria-pressed={summaryFilter === key} onClick={() => setSummaryFilter(key)}>
          <span>{label}</span>
          <strong>{scopedRows.filter(row => matchesStatus(row, key)).length}<small>명</small></strong>
        </button>)}
      </div>
      <div className={styles.statusToolbar}>
        <input type="search" aria-label="진도 현황 학생 검색" placeholder="이름·반·단계 검색" value={search} onChange={event => setSearch(event.target.value)} />
        <select aria-label="수업 요일로 필터" value={dayFilter} onChange={event => setDayFilter(event.target.value)}>
          <option value="">모든 수업 요일</option>
          {weekDays.map(day => <option value={day.n} key={day.n}>{day.label}요일</option>)}
        </select>
      </div>
      <div className={styles.statusTableWrap}>
        <table className={styles.statusTable} role="table" aria-label="학생별 진도 현황">
          <thead role="rowgroup"><tr role="row">
            <th scope="col" role="columnheader">학생</th>
            <th scope="col" role="columnheader">수업 일정</th>
            <th scope="col" role="columnheader">컴퓨터 예정</th>
            <th scope="col" role="columnheader">컴퓨터 실제</th>
            <th scope="col" role="columnheader">교재 실제</th>
            <th scope="col" role="columnheader">상태</th>
          </tr></thead>
          <tbody role="rowgroup">
            {visibleRows.map(({ card, plan, expected, actual, actualDate, book, bookGap, label, status }) => <tr key={card.id} role="row">
              <th scope="row" role="rowheader">
                <a href="#student-progress-detail" onClick={() => onSelect(card.id)}>{card.name}</a>
                <small>{card.group || '반 미등록'}</small>
              </th>
              <td role="cell" className={styles.scheduleCell}><span className={styles.mobileColumn} aria-hidden="true">수업 일정</span>
                <div className={styles.scheduleSlots}>{card.schedule.map(({ day, time }) => <span key={day}><b>{day}</b>{time && <span>{time}</span>}</span>)}</div>
                {card.weekdaySource !== 'lms' && <small>{card.weekdaySource === 'local' ? '개별 조정' : '공통 기본'}</small>}
              </td>
              <td role="cell"><span className={styles.mobileColumn} aria-hidden="true">컴퓨터 예정</span>{expected === null ? <span className={styles.statusEmpty}>—</span> : <>
                <strong>{formatTime(expected)}</strong><small>{plan?.courseId}</small>
              </>}</td>
              <td role="cell"><span className={styles.mobileColumn} aria-hidden="true">컴퓨터 실제</span>{actual ? <>
                <strong>{formatTime(actual.time)}</strong>
                <small>{actual.courseId} · {actualDate.slice(5)} · {actual.source === '교사 승인' ? '교사 승인' : '엑셀'}</small>
              </> : <span className={styles.statusEmpty}>미기록</span>}</td>
              <td role="cell"><span className={styles.mobileColumn} aria-hidden="true">교재 실제</span>{book?.bookTime != null ? <>
                <strong>{formatTime(book.bookTime)}</strong><small>{book.bookCourseId || book.courseId} · {book.date.slice(5)}</small>
              </> : <span className={styles.statusEmpty}>미기록</span>}</td>
              <td role="cell" className={styles.summaryBadges}>
                <span className={styles.summaryBadge} data-tone={status}>{label}</span>
                {bookGap && <span className={styles.summaryBadge} data-tone="book-gap">{bookGap}{book?.date !== actualDate && <small>기록일 다름</small>}</span>}
              </td>
            </tr>)}
          </tbody>
        </table>
        {!visibleRows.length && <p className={styles.empty} role="status">{cards.length ? '선택한 조건에 맞는 학생이 없습니다.' : 'LMS에 등록된 학생이 없습니다.'}</p>}
      </div>
    </> : <>
    <div className={styles.monthSummary}><span><b>{month} 계획</b> {planSnapshot ? `${planSnapshot.date} 기준 · ${plannedCount}명` : `${plannedCount}명`}</span><span><b>공휴일</b> 휴강 {holidays.length}일 · 수업 진행 {classesOnHolidays.length}일</span><span><b>보충</b> {makeupDates.length}일</span><span><b>다음 달</b> {endDate.slice(5)}까지</span><span><b>실제 확인</b> {actualSnapshots.length}회 업로드</span></div>
    {uncoveredYears.length > 0 && <p className={styles.warning}>{uncoveredYears.join(', ')}년 공휴일 자료는 아직 등록되지 않았습니다. 계획을 적용하기 전에 휴강일을 확인해 주세요.</p>}
    <HolidaySettings holidays={publicHolidays} cards={cards} decisions={data.holidayDecisions} onChange={onHolidayDecision} />
    <p className={styles.tableHint}>휴강·소멸은 그 주 수업을 줄이고 이후 TIME을 순연합니다. 보충은 선택한 날짜에 추가 수업을 넣어 그 주 진도를 맞춥니다. 실제 TIME은 엑셀 업로드와 선생님이 승인한 학생 기록을 표시합니다. <a href="#progress-upload">진도 엑셀 올리기 ↓</a></p>
    <div className={styles.tableScroll}><table className={styles.progressTable}><thead><tr><th scope="col" rowSpan={2}>학생</th><th scope="col" rowSpan={2}>월간 계획</th>{weeks.map(week => <th scope="colgroup" colSpan={week.dates.length} key={week.start}>{week.label}<small>{week.dates[0]?.slice(5)}~{week.dates.at(-1)?.slice(5)}</small></th>)}<th scope="col" rowSpan={2}>교재 예정</th></tr><tr>{weeks.flatMap(week => week.dates.map(date => {
      const holiday = koreanHoliday(date);
      const decision = data.holidayDecisions[date];
      return <th scope="col" key={date} className={holiday && decision?.kind !== 'class' ? styles.holidayHeader : date.startsWith(month) ? '' : styles.nextMonthHeader}>{date.slice(5)} {['일', '월', '화', '수', '목', '금', '토'][new Date(`${date}T12:00:00`).getDay()]}{holiday && <small>{holiday} · {decision?.kind === 'class' ? '수업' : decision?.kind === 'makeup' ? `${decision.makeupDate?.slice(5)} 보충` : '휴강'}</small>}{makeupDates.includes(date) && <small>보충 수업</small>}</th>;
    }))}</tr></thead><tbody>{monthPlans.map(({ card, plan, startDate, timeline }) => {
      const book = data.textbook.find(entry => entry.studentId === card.id && entry.targetDate >= `${month}-01` && entry.targetDate <= endDate);
      return <tr key={card.id}><th scope="row"><button type="button" onClick={() => onSelect(card.id)}>{card.name}</button><small>{card.group || '반 미등록'}</small></th><td>{plan ? <><strong>{plan.courseId}</strong><small>{startDate.slice(5)} · TIME {String(plan.time).padStart(2,'0')} 시작</small><small>예정 {timeline.filter(item => item.kind === 'lesson').length}회 · 시험 {timeline.filter(item => item.kind === 'test').length}회</small></> : <span className={styles.tableMissing}>계획 미등록</span>}</td>{studyDates.map(studyDate => {
        const holiday = koreanHoliday(studyDate);
        const scheduled = timeline.filter(item => item.date === studyDate);
        const report = actualSnapshots.find(snapshot => snapshot.date === studyDate);
        const approval = sortedApprovals.find(record => record.studentId === card.id && record.date === studyDate);
        const actual = approval ? toActual(approval) : matchSnapshotRow(card, identities, report);
        return <td key={studyDate} className={`${styles.dailyCell} ${holiday && data.holidayDecisions[studyDate]?.kind !== 'class' ? styles.holidayCell : ''}`}><span className={styles.dailyLabel}>예정</span>{holiday && data.holidayDecisions[studyDate]?.kind !== 'class' && card.weekdays.includes(new Date(`${studyDate}T12:00:00`).getDay()) ? <span className={styles.holidayText}>{holiday} · {data.holidayDecisions[studyDate]?.kind === 'makeup' ? '보충 예정' : '휴강'}</span> : scheduled.length ? scheduled.map((item, index) => <span key={`${item.date}-${index}`} className={item.kind === 'test' ? styles.testChip : styles.timeChip}>{item.makeupFor && '보충 '}{item.kind === 'test' ? `Vol ${item.volume} 시험` : formatTime(item.time)}</span>) : <span className={styles.tableDash}>—</span>}<span className={styles.dailyLabel}>실제</span>{actual ? <><strong>{formatTime(actual.time)}</strong><small>{approval ? '교사 승인' : '엑셀'}</small></> : <span className={styles.tableMissing}>{scheduled.length ? '미기록' : '—'}</span>}</td>;
      })}<td>{book ? <><strong>Vol {book.volume}</strong><small>{book.targetDate.slice(5)} 예정</small></> : <span className={styles.tableDash}>—</span>}</td></tr>;
    })}</tbody></table></div>
    </>}
  </section>;
}

function ImportReview({ rows, originalRows, roster, decisions, choices, pendingIds, onChoice, onDecision, onNameChange }: {
  rows: ProgressRow[];
  originalRows: ProgressRow[];
  roster: RosterIdentity[];
  decisions: Record<string, ImportDecision>;
  choices: Record<string, string>;
  pendingIds: string[];
  onChoice: (rowId: string, studentId: string) => void;
  onDecision: (rowId: string, decision: ImportDecision | undefined) => void;
  onNameChange: (rowId: string, name: string) => void;
}) {
  const reviewRows = rows.filter(row => pendingIds.includes(row.studentId) || decisions[row.studentId]);
  if (!reviewRows.length) return <p className={styles.matchGood}>모든 유효 행이 LMS 학생과 연결됩니다.</p>;
  return <div className={styles.matchReview}>
    <h3>이름 확인 · 수정 / 확정</h3>
    <p>엑셀 ID는 LMS ID와 다를 수 있습니다. 이름이 정확히 일치하지 않으면 자동 연결하지 않습니다. 이름을 고치거나 학생을 선택한 뒤 확정하세요.</p>
    {reviewRows.map(row => {
      const original = originalRows.find(item => item.studentId === row.studentId);
      const suggested = suggestProgressStudents(row.name, roster);
      const other = roster.filter(student => !suggested.some(candidate => candidate.id === student.id));
      const decision = decisions[row.studentId];
      const selected = choices[row.studentId] ?? suggested[0]?.id ?? '';
      return <div className={styles.matchRow} key={row.studentId}>
        <div><strong>엑셀 ID {row.studentId}</strong><span>{row.courseId} · TIME {String(row.time).padStart(2, '0')}</span></div>
        <label>엑셀 이름 수정<input value={row.name} onChange={event => onNameChange(row.studentId, event.target.value)} aria-label={`엑셀 ID ${row.studentId} 이름 수정`} /></label>
        {original && original.name !== row.name && <small>원본 이름: {original.name}</small>}
        <label>LMS 학생 선택<select value={selected} onChange={event => onChoice(row.studentId, event.target.value)} aria-label={`엑셀 ID ${row.studentId} 학생 선택`}>
          <option value="">학생을 선택하세요</option>
          {suggested.length > 0 && <optgroup label="추천 후보">{suggested.map(student => <option key={student.id} value={student.id}>{student.name}</option>)}</optgroup>}
          <optgroup label="전체 학생">{other.map(student => <option key={student.id} value={student.id}>{student.name}</option>)}</optgroup>
        </select></label>
        <div className={styles.matchActions}>
          <button type="button" disabled={!selected} onClick={() => onDecision(row.studentId, { kind: 'match', studentId: selected })}>이 학생으로 확정</button>
          <button type="button" onClick={() => onDecision(row.studentId, { kind: 'skip' })}>명단에 없음 · 제외</button>
          {decision && <button type="button" onClick={() => onDecision(row.studentId, undefined)}>결정 취소</button>}
        </div>
        {decision && <p className={styles.matchStatus}>{pendingIds.includes(row.studentId) ? '같은 학생이 다른 행에도 연결돼 있습니다. 다른 학생을 선택하거나 제외해 주세요.' : decision.kind === 'skip' ? '이 행은 저장에서 제외됩니다.' : `연결 확정: ${roster.find(student => student.id === decision.studentId)?.name || '학생 확인 필요'}`}</p>}
      </div>;
    })}
  </div>;
}

export default function ProgressBoard() {
  const { state, refresh } = useStore();
  const approvedRecords = state.testRecords.filter(isCourseProgressRecord).filter(record => record.status === 'confirmed');
  const roster: RosterStudent[] = state.students;
  const [data, setData] = useState<ProgressData>(emptyProgress);
  const [mode, setMode] = useState<Mode | null>(null);
  const [date, setDate] = useState(today);
  const [dateSource, setDateSource] = useState<'sheet' | 'filename' | 'manual' | null>(null);
  const [preview, setPreview] = useState<ProgressRow[]>([]);
  const [nameCorrections, setNameCorrections] = useState<Record<string, string>>({});
  const [choices, setChoices] = useState<Record<string, string>>({});
  const [decisions, setDecisions] = useState<Record<string, ImportDecision>>({});
  const [filename, setFilename] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [error, setError] = useState('');
  const [saveNotice, setSaveNotice] = useState('');
  const [query, setQuery] = useState('');
  const [tableMonth, setTableMonth] = useState(today().slice(0, 7));
  const [filter, setFilter] = useState<Filter>('all');
  const [group, setGroup] = useState('all');
  const [selectedId, setSelectedId] = useState('');
  const [checked, setChecked] = useState<string[]>([]);
  useEffect(() => {
    const frame = requestAnimationFrame(() => { setData(loadProgress()); });
    return () => cancelAnimationFrame(frame);
  }, []);
  function persist(next: ProgressData) { saveProgress(next); setData(next); }
  async function readFile(file?: File) {
    if (!file) return;
    if (!mode) { setError('먼저 월간 예정 계획용 또는 실제 진도 업로드용을 선택하세요.'); return; }
    setError(''); setSaveNotice(''); setWarnings([]); setPreview([]); setNameCorrections({}); setChoices({}); setDecisions({});
    if (!/\.(xls|xlsx|csv)$/i.test(file.name) || file.size > 2_000_000) { setError('2MB 이하 .xls, .xlsx, .csv 파일만 선택하세요.'); return; }
    try { const parsed = parseProgressWorkbook(await file.arrayBuffer(), file.name); setPreview(parsed.rows); setWarnings(parsed.warnings); setFilename(file.name); setDate(parsed.date ?? ''); setDateSource(parsed.dateSource); }
    catch (e) { setError(e instanceof Error ? e.message : '파일을 읽지 못했습니다.'); }
  }
  function commit() {
    if (!mode || !preview.length) return;
    if (!validDate(date)) { setError('기준 날짜를 확인해 주세요. 파일에 날짜가 없으면 직접 선택해야 합니다.'); return; }
    if (importResolution.pendingRows.length) { setError(`${importResolution.pendingRows.length}행의 학생 연결을 확정하거나 제외해 주세요.`); return; }
    if (!importResolution.matchedRows.length) { setError('연결된 LMS 학생이 없어 저장할 진도가 없습니다.'); return; }
    const snapshot: Snapshot = { date, rows: importResolution.matchedRows, unmatchedRows: importResolution.skippedRows, filename };
    const historyKey = mode === 'plan' ? 'planHistory' : 'actualHistory';
    const history = [...data[historyKey].filter(item => item.date !== date), snapshot].sort((a,b) => a.date.localeCompare(b.date));
    persist({ ...data, [mode]: snapshot, [historyKey]: history });
    setTableMonth(date.slice(0, 7));
    setSaveNotice(`${mode === 'plan' ? '월간 계획' : '실제 진도'}: ${importResolution.matchedRows.length}명 반영, ${importResolution.skippedRows.length}행 제외 · ${date}`);
    setPreview([]); setFilename(''); setError(''); setDateSource(null);
  }
  function setDecision(rowId: string, decision: ImportDecision | undefined) {
    setDecisions(current => { const next = { ...current }; if (decision) next[rowId] = decision; else delete next[rowId]; return next; });
    setError('');
  }
  function setCorrectedName(rowId: string, name: string) {
    setNameCorrections(current => ({ ...current, [rowId]: name }));
    setDecision(rowId, undefined);
  }
  function toggleDay(day: number) {
    const weekdays = data.weekdays.includes(day) ? data.weekdays.filter(d => d !== day) : [...data.weekdays, day].sort();
    if (weekdays.length) persist({ ...data, weekdays });
  }
  function toggleStudentDay(id: string, day: number, current: number[]) {
    const days = current.includes(day) ? current.filter(d => d !== day) : [...current, day].sort();
    if (days.length) persist({ ...data, studentWeekdays: { ...data.studentWeekdays, [id]: days } });
  }
  function resetStudentDays(id: string, inheritedId?: string) {
    const studentWeekdays = { ...data.studentWeekdays };
    delete studentWeekdays[id];
    if (inheritedId) delete studentWeekdays[inheritedId];
    persist({ ...data, studentWeekdays });
  }
  function resetBulkDays() {
    if (!checked.length) return;
    const studentWeekdays = { ...data.studentWeekdays };
    for (const id of checked) {
      delete studentWeekdays[id];
      const inheritedId = cards.find(card => card.id === id)?.plan?.studentId;
      if (inheritedId) delete studentWeekdays[inheritedId];
    }
    persist({ ...data, studentWeekdays }); setChecked([]);
  }
  function saveManual(id: string, plan: ManualPlan) { persist({ ...data, manualPlans: { ...data.manualPlans, [id]: plan } }); }
  function clearManual(id: string) { const manualPlans = { ...data.manualPlans }; delete manualPlans[id]; persist({ ...data, manualPlans }); }
  function setHolidayDecision(date: string, decision: HolidayDecision | null) {
    const holidayDecisions = { ...data.holidayDecisions };
    if (decision) holidayDecisions[date] = decision;
    else delete holidayDecisions[date];
    persist({ ...data, holidayDecisions });
  }

  const identities = roster;
  const importRows = preview.map(row => ({ ...row, name: nameCorrections[row.studentId] ?? row.name }));
  const importResolution = resolveImportRows(importRows, identities, decisions);
  const cards: StudentCard[] = identities.map(student => {
    const manual = data.manualPlans[student.id];
    const excelPlan = matchSnapshotRow(student, identities, data.plan);
    const excelActual = matchSnapshotRow(student, identities, data.actual);
    const latestApproved = approvedRecords.filter(record => record.studentId === student.id).sort((a, b) => b.date.localeCompare(a.date) || (b.confirmedAt || '').localeCompare(a.confirmedAt || ''))[0];
    const excelActualDate = excelActual ? data.actual?.date ?? '' : '';
    const useApproval = latestApproved && latestApproved.date >= excelActualDate;
    const actual = useApproval ? { studentId: student.id, name: student.name, courseId: latestApproved.courseId, time: latestApproved.time, attendance: '', source: '교사 승인' } : excelActual;
    const actualDate = useApproval ? latestApproved.date : excelActualDate;
    const plan = manual ? { studentId: student.id, name: student.name, courseId: manual.courseId, time: manual.time, attendance: '', source: '수동 계획' } : excelPlan;
    const startDate = manual?.date ?? (excelPlan ? data.plan?.date : undefined) ?? '';
    const basicDays = numberedScheduleDays(student.scheduleDays);
    const resolved = resolveScheduleDays(data.studentWeekdays[student.id] ?? (excelPlan ? data.studentWeekdays[excelPlan.studentId] : undefined), basicDays, data.weekdays);
    const schedule = weekDays.filter(day => resolved.days.includes(day.n)).map(day => ({
      day: day.label,
      time: student.scheduleTimes?.[day.key] || (!student.scheduleTimes && basicDays.includes(day.n) ? student.scheduleTime || '' : ''),
    }));
    return { id: student.id, name: student.name, group: student.classGroup, isTest: false, plan, actual, actualDate, startDate, planSource: manual ? 'manual' : excelPlan ? 'excel' : 'none', weekdays: resolved.days, schedule, weekdaySource: resolved.source, status: classify(plan, actual, startDate, actualDate || today(), resolved.days, data.holidayDecisions) };
  });
  const groups = [...new Set(roster.map(student => student.classGroup).filter(Boolean))].sort();
  const filtered = cards.filter(card => {
    if (group !== 'all' && card.group !== group) return false;
    if (query && !`${card.name} ${card.group} ${card.plan?.courseId || ''} ${card.actual?.courseId || ''}`.toLocaleLowerCase().includes(query.toLocaleLowerCase())) return false;
    return filter === 'all' || (filter === 'unplanned' && !card.plan) || (filter === 'on-track' && card.status === '계획대로') || (filter === 'delayed' && card.status.includes('지연')) || (filter === 'ahead' && card.status.includes('앞섬')) || (filter === 'review' && ['계획 기준일 확인', '단계 확인', '범위 확인'].includes(card.status));
  });
  const selected = filtered.find(card => card.id === selectedId) ?? filtered[0];
  const selectedBookRecord = selected ? approvedRecords.filter(record => record.studentId === selected.id && record.bookTime != null).sort((a, b) => (b.confirmedAt || b.submittedAt || b.date).localeCompare(a.confirmedAt || a.submittedAt || a.date))[0] ?? null : null;
  const matchedPlanIds = new Set(cards.map(card => matchSnapshotRow({ id: card.id, name: card.name }, identities, data.plan)?.studentId).filter(Boolean));
  const matchedActualIds = new Set(cards.map(card => matchSnapshotRow({ id: card.id, name: card.name }, identities, data.actual)?.studentId).filter(Boolean));
  const unmatched = [...(data.plan?.rows.filter(row => !matchedPlanIds.has(row.studentId)).map(row => ({ ...row, kind: '계획' })) ?? []), ...(data.plan?.unmatchedRows?.map(row => ({ ...row, kind: '계획 제외' })) ?? []), ...(data.actual?.rows.filter(row => !matchedActualIds.has(row.studentId)).map(row => ({ ...row, kind: '실제' })) ?? []), ...(data.actual?.unmatchedRows?.map(row => ({ ...row, kind: '실제 제외' })) ?? [])];
  const visibleRealIds = filtered.filter(card => !card.isTest).map(card => card.id);
  const previewMatched = importResolution.matchedRows.length;

  return <div className={styles.page}>
    <header><h1>진도 관리</h1></header>
    <MonthlyProgressTable cards={cards} data={data} approvedRecords={approvedRecords} month={tableMonth} onMonthChange={setTableMonth} onSelect={id => { setGroup('all'); setFilter('all'); setQuery(''); setSelectedId(id); }} onHolidayDecision={setHolidayDecision} />
    <section className={styles.card}><div className={styles.sectionHead}><div><h2>학생 전체 목록</h2><p>LMS 학생 {roster.length}명 · 수업 요일은 학생 기본 정보에서 불러옵니다.</p></div><button type="button" className={styles.refreshButton} onClick={() => void refresh()}>기본 정보 새로고침</button></div>
      <div className={styles.toolbar}><input aria-label="학생 검색" placeholder="이름·반·단계 검색" value={query} onChange={event => setQuery(event.target.value)} /><select aria-label="반 필터" value={group} onChange={event => setGroup(event.target.value)}><option value="all">전체 반</option>{groups.map(value => <option key={value}>{value}</option>)}</select><select aria-label="상태 필터" value={filter} onChange={event => setFilter(event.target.value as Filter)}><option value="all">전체 상태</option><option value="unplanned">계획 미등록</option><option value="on-track">계획대로</option><option value="delayed">지연</option><option value="ahead">앞섬</option><option value="review">확인 필요</option></select></div>
      <div className={styles.bulk}><label><input type="checkbox" checked={visibleRealIds.length > 0 && visibleRealIds.every(id => checked.includes(id))} onChange={event => setChecked(current => event.target.checked ? [...new Set([...current, ...visibleRealIds])] : current.filter(id => !visibleRealIds.includes(id)))} /> 보이는 실제 학생 선택</label><span>{checked.length}명 선택</span><button type="button" disabled={!checked.length} onClick={resetBulkDays}>선택 학생을 LMS 기본 요일로 되돌리기</button></div>
      <div className={styles.board}><div className={styles.list}>{!filtered.length ? <p className={styles.empty}>조건에 맞는 학생이 없습니다.</p> : filtered.map(card => <div className={styles.studentRow} key={card.id}><input aria-label={`${card.name} 선택`} type="checkbox" disabled={card.isTest} checked={checked.includes(card.id)} onChange={event => setChecked(current => event.target.checked ? [...current, card.id] : current.filter(id => id !== card.id))} /><button type="button" className={selected?.id === card.id ? styles.selected : ''} onClick={() => setSelectedId(card.id)} aria-pressed={selected?.id === card.id}><strong>{card.name}</strong><span>{card.group || '반 미등록'} · {card.plan ? labelFor(card.plan) : card.actual ? `${labelFor(card.actual)} (실제)` : '계획 미등록'}</span><small>{card.status} · 주 {card.weekdays.length}일 {card.weekdaySource === 'lms' ? '(LMS)' : card.weekdaySource === 'local' ? '(로컬 변경)' : '(공통 기본)'}</small></button></div>)}</div>{selected ? <StudentDetail key={selected.id} card={selected} data={data} bookRecord={selectedBookRecord} onSaveManual={saveManual} onClearManual={clearManual} onToggleDay={toggleStudentDay} onResetDays={resetStudentDays} /> : <div className={styles.detail} id="student-progress-detail" tabIndex={-1}><p>학생을 선택하세요.</p></div>}</div>
    </section>
    <ProgressApproval />
    <div className={styles.grid}>
      <section id="progress-upload" className={styles.card}>
        <h2>진도 엑셀 업로드</h2>
        <p>파일 용도를 선택하고 학생 연결을 확인한 뒤 적용하세요. 업로드 결과는 현재 브라우저에 저장됩니다.</p>
        <div className={styles.segment} role="group" aria-label="업로드 종류">
          <button type="button" aria-pressed={mode === 'plan'} className={mode === 'plan' ? styles.active : ''} onClick={() => { setMode('plan'); setPreview([]); setFilename(''); }}>진도 예정 계획용</button>
          <button type="button" aria-pressed={mode === 'actual'} className={mode === 'actual' ? styles.active : ''} onClick={() => { setMode('actual'); setPreview([]); setFilename(''); }}>실제 진도 업로드용</button>
        </div>
        <p className={styles.muted}>{mode === 'plan' ? '기준일부터 학생별 수업 요일에 TIME을 배정합니다. 수업 요일이 없으면 공통 예비 요일을 사용합니다.' : mode === 'actual' ? '업로드 기준일의 실제 TIME을 기록합니다. 날짜별 기록은 누적되어 표에 표시됩니다.' : '업로드 종류를 선택하면 파일을 고를 수 있습니다.'}</p>
        <label className={styles.field}>엑셀 기준일 <input type="date" value={date} onChange={event => { setDate(event.target.value); setDateSource('manual'); }} /></label>
        {filename && <p className={styles.dateSource}>{dateSource === 'sheet' ? '엑셀 날짜 열에서 읽었습니다.' : dateSource === 'filename' ? '파일명 날짜에서 읽었습니다. 이 파일에는 날짜 열이 없어 적용 전 확인해 주세요.' : dateSource === 'manual' ? '직접 선택한 날짜입니다.' : '날짜를 찾지 못했습니다. 기준일을 직접 선택해 주세요.'}</p>}
        <label className={styles.upload}>엑셀 선택 (.xls / .xlsx / .csv)<input type="file" accept=".xls,.xlsx,.csv" disabled={!mode} onChange={event => { const file = event.target.files?.[0]; event.target.value = ''; void readFile(file); }} /></label>
        {error && <p role="alert" className={styles.error}>{error}</p>}
        {saveNotice && <p role="status" className={styles.matchGood}>{saveNotice}. 위 월간 진도표에 반영했습니다.</p>}
        {preview.length > 0 && <div className={styles.preview}>
          <strong>{filename} · 유효 진도 {preview.length}행</strong>
          <p>연결 {previewMatched}명 · 확인 필요 {importResolution.pendingRows.length}행 · 제외 {importResolution.skippedRows.length}행</p>
          <ImportReview rows={importRows} originalRows={preview} roster={identities} decisions={decisions} choices={choices} pendingIds={importResolution.pendingRows.map(row => row.studentId)}
            onChoice={(rowId, studentId) => { setChoices(current => ({ ...current, [rowId]: studentId })); setDecision(rowId, undefined); }}
            onDecision={setDecision} onNameChange={setCorrectedName} />
          {warnings.map((warning, index) => <p key={index} className={styles.warning}>{warning}</p>)}
          <button className={styles.primary} type="button" onClick={commit} disabled={!mode || importResolution.pendingRows.length > 0 || previewMatched === 0 || !validDate(date)}>
            {mode === 'plan' ? '월간 계획' : '실제 진도'} {previewMatched}명 표에 적용·저장
          </button>
          {importResolution.pendingRows.length > 0 && <p className={styles.muted}>이름 확인이 필요한 {importResolution.pendingRows.length}행을 확정하거나 제외하면 적용할 수 있습니다.</p>}
        </div>}
        <div className={styles.saved}><span>계획: {data.plan ? `${data.plan.date} · ${data.plan.rows.length}명` : '없음'}</span><span>실제: {data.actual ? `${data.actual.date} · ${data.actual.rows.length}명` : '없음'}</span></div>
        {(data.planHistory.length > 0 || data.actualHistory.length > 0) && <div className={styles.history}><b>업로드 이력</b><div>{data.planHistory.map(item => <button key={`p-${item.date}`} type="button" onClick={() => setData(current => ({ ...current, plan: item }))}>계획 {item.date}</button>)}{data.actualHistory.map(item => <button key={`a-${item.date}`} type="button" onClick={() => setData(current => ({ ...current, actual: item }))}>실제 {item.date}</button>)}</div></div>}
      </section>
      <section className={styles.card}><h2>공통 예비 요일</h2><p>LMS 기본 정보에 수업 요일이 없는 학생에게만 적용합니다. 학생의 기본 요일이 우선합니다.</p><div className={styles.days}>{weekDays.map(day => <button key={day.n} type="button" className={data.weekdays.includes(day.n) ? styles.dayOn : ''} onClick={() => toggleDay(day.n)} aria-pressed={data.weekdays.includes(day.n)}>{day.label}</button>)}</div><p className={styles.muted}>예비 {data.weekdays.length}일/주 · 학생별 로컬 변경은 학생 상세에서 관리</p><div className={styles.volumes}><div><b>Vol 1</b><span>TIME 01–12</span></div><div><b>Vol 2</b><span>TIME 13–24</span></div><div><b>Vol 3</b><span>TIME 25–35</span></div></div><p className={styles.testNote}>Vol 종료 후 다음 수업일에 컴퓨터 테스트와 종이 테스트를 함께 배정합니다.</p></section>
    </div>
    {unmatched.length > 0 && <section className={styles.card}><h2>엑셀 명단 확인·제외 · {unmatched.length}행</h2><p>LMS 학생과 연결하지 않은 행입니다. 이전 업로드에서 남은 행은 파일을 다시 올려 수정·확정할 수 있습니다.</p><div className={styles.studentEntries}>{unmatched.map(row => <div key={`${row.kind}-${row.studentId}`}><b>{row.kind}</b> · {row.name || row.studentId} · {labelFor(row)}</div>)}</div></section>}
  </div>;
}
