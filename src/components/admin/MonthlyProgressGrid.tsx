'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { volumeFor, type HolidayDecision, type PlanDay } from '@/lib/course-progress';
import { examLabel, type VolumeExam } from '@/lib/exam-schedule';
import {
  actualLine, bucketFor, columnX, formatDelta, formatMonthDay, formatMonthTitle, heatLabel, lineSegments,
  monthGridColumns, nextVolumeAssessment, planLine, sessionTone, shiftMonth, statusWord, timeScale, timeTop,
  uncoveredHolidayYears, volumeMarks, weekGridColumns, type GridBucket, type GridColumn, type HeatTone,
} from '@/lib/monthly-progress-grid';
import { formatWeekRange, mondayOf, shiftWeek } from '@/lib/weekly-schedule';
import styles from './monthly-progress-grid.module.css';

export type MonthlyGridRow = {
  id: string;
  name: string;
  group: string;
  weekdays: number[];
  timeline: PlanDay[];
  planCourseId: string | null;
  actuals: { date: string; courseId: string; time: number }[];
  expected: number | null;
  actualTime: number | null;
  actualCourseId: string | null;
  actualDate: string;
  label: string;
  status: 'on-track' | 'ahead' | 'delayed' | 'review';
  bookGap: string | null;
  bookLabel: string | null;
  bookTime: number | null;
  progressLabel: string;
  exams: VolumeExam[];
  absenceDates: string[];
};

type Presented = ReturnType<typeof presentRow>;

const AVATARS: [string, string][] = [
  ['#D9EDE7', '#0B6B5D'], ['#E4E8F2', '#3A4A7A'], ['#F3E4EC', '#8A3D66'], ['#F4E7D8', '#8A5A28'],
  ['#E5F0E2', '#3C6B38'], ['#E3EEF6', '#2A5D7C'], ['#F6E9D6', '#8B4D1F'], ['#E8E4F4', '#5A4A8A'],
  ['#F8E6E3', '#9A3F36'], ['#DCECF4', '#215F78'], ['#E6F3EA', '#2F6A45'], ['#F3E9D8', '#7A5420'],
];
const TONE_CLASS: Record<GridBucket, string> = {
  on: styles.toneOn, ahead: styles.toneAhead, behind: styles.toneBehind, none: styles.toneNone,
};
const SWATCH: Record<Exclude<HeatTone, 'holiday' | 'off'>, string> = {
  h2: styles.swH2, h1: styles.swH1, h0: styles.swH0, hn: styles.swHn, ghost: styles.swGhost, empty: styles.swEmpty,
};

function avatarPaint(name: string, muted: boolean) {
  if (muted) return { background: '#ECEAE6', color: '#7A756C' };
  let hash = 0;
  for (const char of name) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  const [background, color] = AVATARS[hash % AVATARS.length];
  return { background, color };
}

function givenName(name: string) {
  const trimmed = name.trim();
  return trimmed.length <= 2 ? trimmed : trimmed.slice(-2);
}

function presentRow(row: MonthlyGridRow, columns: GridColumn[], referenceDate: string, today: string) {
  const bucket = bucketFor(row.status);
  const word = statusWord(row.status, row.label);
  const comparable = row.status === 'on-track' || row.status === 'ahead' || row.status === 'delayed';
  const difference = comparable && row.expected !== null && row.actualTime !== null ? row.actualTime - row.expected : null;
  const plan = planLine(columns, row.timeline, row.weekdays);
  const actual = actualLine(columns, row.actuals);
  const displayTime = row.actualTime ?? row.expected;
  const displayCourse = row.actualCourseId ?? row.planCourseId;
  const cells = columns.map(column => {
    const day = new Date(`${column.date}T12:00:00`).getDay();
    const scheduled = (row.weekdays.includes(day) && !column.cancelled) || row.timeline.some(item => item.date === column.date);
    const future = referenceDate ? column.date > referenceDate : column.date > today;
    const recorded = row.actuals.find(item => item.date === column.date) ?? null;
    const plannedItem = row.timeline.find(item => item.date === column.date && (item.kind === 'lesson' || item.kind === 'test'));
    const planned = plannedItem && row.planCourseId ? { courseId: row.planCourseId, time: plannedItem.time } : null;
    const tone = sessionTone({ cancelled: column.cancelled, scheduled, future, actual: recorded, planned });
    return {
      tone,
      label: heatLabel({
        date: column.date, holidayName: column.holidayName, cancelled: column.cancelled, makeup: column.makeup,
        tone, actualTime: recorded?.time ?? null, plannedTime: planned?.time ?? null,
      }),
    };
  });
  return { bucket, word, difference, plan, actual, displayTime, displayCourse, cells, marks: volumeMarks(plan) };
}

function segmentsAt(ys: (number | null)[], count: number) {
  const segments: { x: number; y: number }[][] = [];
  let current: { x: number; y: number }[] = [];
  ys.forEach((y, index) => {
    if (y === null) {
      if (current.length) segments.push(current);
      current = [];
      return;
    }
    current.push({ x: columnX(index, count), y });
  });
  if (current.length) segments.push(current);
  return segments;
}

function TrackSvg({ columns, planSegments, actualSegments, bands }: {
  columns: GridColumn[];
  planSegments: { x: number; y: number }[][];
  actualSegments: { x: number; y: number }[][];
  bands: boolean;
}) {
  const count = columns.length || 1;
  return <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    {bands && columns.map((column, index) => column.cancelled ? <rect key={column.date} x={(index / count) * 100} y="0" width={100 / count} height="100" fill="rgba(155,44,44,.07)" /> : null)}
    {actualSegments.filter(segment => segment.length > 1).map((segment, index) => <path key={`fill-${index}`} d={`M ${segment[0].x} 100 ${segment.map(point => `L ${point.x} ${point.y}`).join(' ')} L ${segment[segment.length - 1].x} 100 Z`} fill="rgba(11,107,93,.14)" />)}
    {planSegments.filter(segment => segment.length > 1).map((segment, index) => <polyline key={`plan-${index}`} points={segment.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke="rgba(11,107,93,.42)" strokeWidth="2.3" strokeDasharray="5 4" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
    {actualSegments.filter(segment => segment.length > 1).map((segment, index) => <polyline key={`actual-${index}`} points={segment.map(point => `${point.x},${point.y}`).join(' ')} fill="none" stroke="#0B6B5D" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
  </svg>;
}

function TrackView({ columns, presented, referenceDate, actualDate, expected, actualTime, bookTime, spark = false }: {
  columns: GridColumn[];
  presented: Presented;
  referenceDate: string;
  actualDate: string;
  expected: number | null;
  actualTime: number | null;
  bookTime: number | null;
  spark?: boolean;
}) {
  const count = columns.length;
  const scale = timeScale([...presented.plan, ...presented.actual, expected, actualTime, bookTime].filter((value): value is number => value !== null));
  // A one-TIME gap is only a few pixels on the month-long scale, so the actual
  // mark lifts off the plan line by a fixed step. The heatmap still uses the real difference.
  const lift = (time: number, planned: number | null) => {
    if (planned === null) return timeTop(time, scale);
    return Math.min(90, Math.max(8, timeTop(planned, scale) - (time - planned) * 16));
  };
  const planSegments = lineSegments(presented.plan, count, scale);
  const actualSegments = segmentsAt(presented.actual.map((time, index) => time === null ? null : lift(time, presented.plan[index])), count);
  const blank = presented.plan.every(value => value === null) && presented.actual.every(value => value === null) && actualTime === null && expected === null && bookTime === null;
  const referenceIndex = columns.findIndex(column => column.date === referenceDate);
  const firstActual = presented.actual.findIndex(value => value !== null);
  const snapped = columns.findLastIndex(column => column.date <= (actualDate || referenceDate));
  const markerIndex = actualTime !== null || expected !== null ? (snapped >= 0 ? snapped : firstActual) : -1;
  const planAtMarker = markerIndex >= 0 ? presented.plan[markerIndex] : null;
  const planTop = expected === null ? null : timeTop(planAtMarker ?? expected, scale);
  const actualTop = actualTime === null || markerIndex < 0 ? null : lift(actualTime, planAtMarker);
  const bookAnchor = markerIndex >= 0 ? markerIndex : snapped;
  const bookTop = bookTime === null || bookAnchor < 0 ? null : lift(bookTime, actualTime ?? planAtMarker);
  const bookWhisker = bookTop !== null && actualTop !== null && bookTop !== actualTop;
  const bookWhiskerTop = bookWhisker ? Math.min(bookTop, actualTop) : 0;
  const bookWhiskerHeight = bookWhisker ? Math.abs(bookTop - actualTop) : 0;
  const showStart = firstActual >= 0 && firstActual !== markerIndex;
  const showWhisker = planTop !== null && actualTop !== null && planTop !== actualTop;
  const whiskerTop = showWhisker ? Math.min(planTop, actualTop) : 0;
  const whiskerHeight = showWhisker ? Math.abs(planTop - actualTop) : 0;
  return <div className={spark ? styles.sparkTrack : styles.track}>
    {!spark && <div className={styles.trackBg} style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      {columns.map((column, index) => <span key={column.date} className={column.cancelled ? styles.cellHoli : index === referenceIndex ? styles.cellRef : undefined} />)}
    </div>}
    {blank ? <div className={styles.emptyMsg}>아직 기록이 없습니다</div> : <TrackSvg columns={columns} planSegments={planSegments} actualSegments={actualSegments} bands={spark} />}
    {!spark && presented.marks.map(mark => <span key={`${mark.label}-${mark.index}`} className={styles.volume} style={{ left: `${columnX(mark.index, count)}%` }}>{mark.label}</span>)}
    {showWhisker && <i className={styles.whisker} style={{ left: `${columnX(markerIndex, count)}%`, top: `${whiskerTop}%`, height: `${whiskerHeight}%` }} />}
    {planTop !== null && markerIndex >= 0 && <i className={`${styles.marker} ${styles.markerPlan}`} style={{ left: `${columnX(markerIndex, count)}%`, top: `${planTop}%` }} />}
    {showStart && <i className={`${styles.marker} ${styles.markerStart}`} style={{ left: `${columnX(firstActual, count)}%`, top: `${lift(presented.actual[firstActual] ?? 0, presented.plan[firstActual])}%` }} />}
    {bookWhisker && <i className={`${styles.whisker} ${styles.whiskerBook}`} style={{ left: `${columnX(bookAnchor, count)}%`, top: `${bookWhiskerTop}%`, height: `${bookWhiskerHeight}%` }} />}
    {actualTop !== null && <i className={`${styles.marker} ${styles.markerActual}`} title={`컴퓨터 TIME ${actualTime}`} style={{ left: `${columnX(markerIndex, count)}%`, top: `${actualTop}%` }} />}
    {bookTop !== null && <i className={`${styles.marker} ${styles.markerBook}`} title={`교재 TIME ${bookTime}`} style={{ left: `${columnX(bookAnchor, count)}%`, top: `${bookTop}%` }} />}
  </div>;
}

function dayMark(column: GridColumn, row: MonthlyGridRow) {
  const weekday = new Date(`${column.date}T12:00:00`).getDay();
  if (row.absenceDates.includes(column.date)) return { text: '결석', kind: 'absence' as const };
  if (column.cancelled) return { text: '휴강', kind: 'holiday' as const };
  if (row.weekdays.includes(weekday)) return { text: '수업', kind: 'class' as const };
  return { text: '', kind: 'off' as const };
}

function Heatmap({ columns, presented, row, markExams = false }: { columns: GridColumn[]; presented: Presented; row: MonthlyGridRow; markExams?: boolean }) {
  return <div>
    <div className={styles.heat} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
      {presented.cells.map((cell, index) => {
        const mark = dayMark(columns[index], row);
        const exams = markExams ? row.exams.filter(exam => exam.date === columns[index].date) : [];
        return <div key={columns[index].date} className={`${styles.heatCell} ${cell.tone === 'holiday' || mark.kind === 'holiday' ? styles.heatHoli : ''} ${mark.kind === 'absence' ? styles.heatAbsence : ''} ${mark.kind === 'class' ? styles.heatClass : ''}`} title={`${cell.label}${mark.text ? ` · ${mark.text}` : ''}${exams.map(exam => ` · Vol ${exam.volume} 시험`).join('')}`}>
          {cell.tone !== 'holiday' && cell.tone !== 'off' && mark.kind !== 'absence' && <i className={`${styles.sw} ${SWATCH[cell.tone]}`} />}
          {mark.kind === 'absence' && <b className={styles.markAbs}>결</b>}
        </div>;
      })}
    </div>
    <div className={styles.markRow} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
      {columns.map(column => {
        const mark = dayMark(column, row);
        const exams = markExams ? row.exams.filter(exam => exam.date === column.date) : [];
        return <span key={column.date} className={mark.kind === 'absence' ? styles.markAbs : mark.kind === 'holiday' ? styles.markOff : mark.kind === 'class' ? styles.markOn : undefined}>{mark.text}{exams.map(exam => <b key={exam.volume} className={styles.examBadge}>Vol {exam.volume}</b>)}</span>;
      })}
    </div>
  </div>;
}

function ExamLine({ exams }: { exams: VolumeExam[] }) {
  return <p className={styles.examLine}>{exams.map(exam => examLabel(exam)).join(' · ')}</p>;
}

function ProgressCaption({ label }: { label: string }) {
  return <p className={`${styles.progressLine} ${label.includes('승인 대기') ? styles.progressPending : ''}`}>{label}</p>;
}

function Detail({ row, presented, columns, referenceDate, sheet = false, onClose, absenceTools }: {
  row: MonthlyGridRow;
  presented: Presented;
  columns: GridColumn[];
  referenceDate: string;
  sheet?: boolean;
  onClose?: () => void;
  absenceTools?: ReactNode;
}) {
  const assessment = nextVolumeAssessment(presented.displayTime);
  const goal = [...presented.plan].reverse().find((value): value is number => value !== null);
  const hasTrack = presented.plan.some(value => value !== null) || presented.actual.some(value => value !== null);
  const records = [...row.actuals].sort((a, b) => a.date.localeCompare(b.date));
  const tag = [
    row.group || '반 미등록',
    presented.displayCourse,
    presented.displayTime ? `Vol ${volumeFor(presented.displayTime)}` : null,
    presented.displayTime ? `TIME ${presented.displayTime}` : null,
  ].filter(Boolean).join(' · ');
  const deltaClass = presented.difference !== null && presented.difference > 0 ? styles.up : presented.difference !== null && presented.difference < 0 ? styles.down : undefined;
  return <div>
    <div className={sheet ? styles.sheetHead : styles.panelHead}>
      <div className={`${styles.avatar} ${sheet ? styles.sheetAvatar : styles.panelAvatar}`} style={avatarPaint(row.name, presented.bucket === 'none')}>{givenName(row.name)}</div>
      <div>
        <h2>{row.name}</h2>
        <span className={styles.tag}>{tag}</span>
      </div>
      {sheet && <button type="button" className={styles.closeBtn} aria-label="상세 닫기" onClick={onClose}>×</button>}
    </div>
    <div className={styles.kpis}>
      <div className={styles.kpi}><div className={styles.kpiKey}>계획</div><div className={styles.kpiValue}>{row.expected ?? '—'}</div></div>
      <div className={styles.kpi}><div className={styles.kpiKey}>실제</div><div className={styles.kpiValue}>{row.actualTime ?? '—'}</div></div>
      <div className={styles.kpi}><div className={styles.kpiKey}>차이</div><div className={`${styles.kpiValue} ${deltaClass ?? ''}`}>{presented.difference === null ? '—' : formatDelta(presented.difference)}</div></div>
    </div>
    {presented.word === '확인' && <p className={styles.bookLine}>{row.label}</p>}
    <ProgressCaption label={row.progressLabel} />
    {row.bookGap && <p className={styles.bookLine}>{row.bookGap}</p>}
    <ExamLine exams={row.exams} />
    {absenceTools}
    {hasTrack && columns.length > 0 && <div className={styles.block}>
      <h3>이번 달 흐름</h3>
      <div className={styles.spark}>
        <TrackView columns={columns} presented={presented} referenceDate={referenceDate} actualDate={row.actualDate} expected={row.expected} actualTime={row.actualTime} bookTime={row.bookTime} spark />
        <div className={styles.sparkCaption}>
          <span>{formatMonthDay(columns[0].date)}</span>
          <span>{goal !== undefined ? `계획 목표 TIME ${goal}` : '계획 없음'}</span>
          <span>{formatMonthDay(columns[columns.length - 1].date)}</span>
        </div>
      </div>
    </div>}
    {assessment && presented.displayTime !== null && <div className={styles.assessment}>
      <div className={styles.assessmentKey}>다음 평가 예정</div>
      <div className={styles.assessmentTitle}>{assessment.title}</div>
      <p>Vol {assessment.volume}은 TIME {assessment.end}에서 끝납니다. {assessment.remaining === 0 ? '다음 수업일에 종료 평가가 예정되어 있습니다.' : <>지금 {presented.displayTime}이므로 <b>{assessment.remaining} TIME</b> 남았습니다.</>}</p>
    </div>}
    {records.length > 0 && <div className={styles.block}>
      <h3>기록된 수업</h3>
      <ul className={styles.recordList}>{records.map(record => <li key={`${record.date}-${record.courseId}`}>{formatMonthDay(record.date)} · {record.courseId} · TIME {record.time}</li>)}</ul>
    </div>}
    {!row.planCourseId && <p className={styles.note}>이 학생의 진도 계획이 아직 등록되어 있지 않습니다. 계획은 엑셀 업로드나 학생별 수동 등록으로 이 브라우저에만 저장됩니다.</p>}
  </div>;
}

function SwatchRow({ row, presented, columns, referenceDate, markExams = false }: {
  row: MonthlyGridRow;
  presented: Presented;
  columns: GridColumn[];
  referenceDate: string;
  markExams?: boolean;
}) {
  return <>
    <div className={styles.who}>
      <div className={styles.avatar} style={avatarPaint(row.name, presented.bucket === 'none')}>{givenName(row.name)}</div>
      <div className={styles.whoMeta}><div className={styles.name}>{row.name}</div><div className={styles.className}>{[row.group || '반 미등록', presented.displayCourse].filter(Boolean).join(' · ')}</div></div>
      <span className={`${styles.chip} ${TONE_CLASS[presented.bucket]}`}>{presented.difference === null ? presented.word === '확인' ? '확인' : '미기록' : formatDelta(presented.difference)}</span>
    </div>
    <div className={styles.mid}>
      <TrackView columns={columns} presented={presented} referenceDate={referenceDate} actualDate={row.actualDate} expected={row.expected} actualTime={row.actualTime} bookTime={row.bookTime} />
      <Heatmap columns={columns} presented={presented} row={row} markExams={markExams} />
      <ProgressCaption label={row.progressLabel} />
      <ExamLine exams={row.exams} />
    </div>
    <div className={styles.right}>
      <div className={styles.state} data-tone={presented.bucket}>{presented.word}</div>
      {presented.difference !== null && row.expected !== null && row.actualTime !== null && <div className={styles.nums}>{row.expected} → <b>{row.actualTime}</b></div>}
      {presented.word === '확인' && <div className={styles.nums}>{row.label}</div>}
    </div>
  </>;
}

export default function MonthlyProgressGrid({ month, today, rows, weekdays, holidayDecisions, extraDates, makeupDates, onMonthChange, onSelect, holidayOpen, onToggleHoliday, holidayPanel, renderAbsenceTools, weekNav }: {
  month: string;
  today: string;
  rows: MonthlyGridRow[];
  weekdays: number[];
  holidayDecisions: Record<string, HolidayDecision>;
  extraDates: string[];
  makeupDates: string[];
  onMonthChange: (month: string) => void;
  weekNav?: { monday: string; onChange: (monday: string) => void };
  onSelect: (id: string) => void;
  holidayOpen: boolean;
  onToggleHoliday: () => void;
  holidayPanel: ReactNode;
  renderAbsenceTools?: (studentId: string) => ReactNode;
}) {
  const [query, setQuery] = useState('');
  const [bucket, setBucket] = useState<GridBucket | 'all'>('all');
  const [selectedId, setSelectedId] = useState('');
  const [sheetId, setSheetId] = useState<string | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const grid = weekNav
    ? weekGridColumns(weekNav.monday, weekdays, holidayDecisions, extraDates, makeupDates, today)
    : monthGridColumns(month, weekdays, holidayDecisions, extraDates, makeupDates, today);
  const { columns, referenceDate, pastLessons, remainingLessons } = grid;
  const uncovered = uncoveredHolidayYears(columns);
  const term = query.trim().toLowerCase();
  const priority: Record<GridBucket, number> = { behind: 0, ahead: 1, none: 2, on: 3 };
  const searched = rows.filter(row => `${row.name} ${row.group} ${row.planCourseId ?? ''} ${row.actualCourseId ?? ''}`.toLowerCase().includes(term));
  const counts = {
    on: searched.filter(row => bucketFor(row.status) === 'on').length,
    ahead: searched.filter(row => bucketFor(row.status) === 'ahead').length,
    behind: searched.filter(row => bucketFor(row.status) === 'behind').length,
    none: searched.filter(row => bucketFor(row.status) === 'none').length,
  };
  const visible = searched.filter(row => bucket === 'all' || bucketFor(row.status) === bucket)
    .sort((a, b) => priority[bucketFor(a.status)] - priority[bucketFor(b.status)] || a.name.localeCompare(b.name, 'ko'));
  const selected = visible.find(row => row.id === selectedId) ?? visible[0] ?? null;
  const selectedView = selected ? presentRow(selected, columns, referenceDate, today) : null;
  const sheetRow = rows.find(row => row.id === sheetId) ?? null;
  const sheetView = sheetRow ? presentRow(sheetRow, columns, referenceDate, today) : null;
  const total = searched.length;
  const cancelled = columns.filter(column => column.cancelled).length;
  const basis = referenceDate || (today.startsWith(month) ? today : columns[0]?.date || `${month}-01`);

  useEffect(() => {
    if (!sheetId || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const previously = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    dialog.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { setSheetId(null); return; }
      if (event.key !== 'Tab') return;
      const items = [...dialog.querySelectorAll<HTMLElement>('button, [href], input, select, textarea')];
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) { event.preventDefault(); last.focus(); }
      else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus(); }
    };
    document.addEventListener('keydown', onKey);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.removeEventListener('keydown', onKey);
      document.body.style.overflow = previousOverflow;
      previously?.focus();
    };
  }, [sheetId]);

  function choose(id: string) {
    setSelectedId(id);
    onSelect(id);
    if (window.matchMedia('(max-width: 768px)').matches) setSheetId(id);
  }
  function toggleBucket(next: GridBucket) {
    setBucket(current => current === next ? 'all' : next);
  }

  const stats: { key: GridBucket; label: string; count: number; bar: string }[] = [
    { key: 'on', label: '계획대로', count: counts.on, bar: styles.barOn },
    { key: 'ahead', label: '앞섬', count: counts.ahead, bar: styles.barAhead },
    { key: 'behind', label: '지연', count: counts.behind, bar: styles.barBehind },
    { key: 'none', label: '미기록', count: counts.none, bar: styles.barNone },
  ];

  return <section className={styles.wrap} aria-label={weekNav ? '주간 진도표' : '월간 진도표'}>
    <div className={styles.strip}>
      <div className={styles.stripTop}>
        {weekNav ? <div className={`${styles.monthNav} ${styles.weekNav}`}>
          <button type="button" className={styles.iconBtn} aria-label="이전 주" onClick={() => weekNav.onChange(shiftWeek(weekNav.monday, -1))}>‹</button>
          <div className={styles.weekTitle}>{formatWeekRange(weekNav.monday)}</div>
          <button type="button" className={styles.iconBtn} aria-label="다음 주" onClick={() => weekNav.onChange(shiftWeek(weekNav.monday, 1))}>›</button>
          <button type="button" className={styles.thisWeek} onClick={() => weekNav.onChange(mondayOf(today))}>이번 주</button>
        </div> : <div className={styles.monthNav}>
          <button type="button" className={styles.iconBtn} aria-label="이전 달" onClick={() => onMonthChange(shiftMonth(month, -1))}>‹</button>
          <label className={styles.monthLabel}>
            <span>{formatMonthTitle(month)}</span>
            <input aria-label="진도표 표시 월" type="month" value={month} onChange={event => { if (event.target.value) onMonthChange(event.target.value); }} />
          </label>
          <button type="button" className={styles.iconBtn} aria-label="다음 달" onClick={() => onMonthChange(shiftMonth(month, 1))}>›</button>
        </div>}
        <div className={styles.meta}>기준일 <b>{formatMonthDay(basis)}</b> · 지난 수업 <b>{pastLessons}</b>회 · 남은 수업 <b>{remainingLessons}</b>회</div>
        <div className={styles.spacer} />
        <div className={styles.legend} aria-hidden="true">
          <span><i className={styles.lineKey} />컴퓨터</span>
          <span><i className={styles.bookKey} />교재</span>
          <span><i className={styles.lineKeyPlan} />계획</span>
        </div>
        <input className={styles.search} type="search" aria-label="진도 현황 학생 검색" placeholder="이름·반·단계 검색" value={query} onChange={event => setQuery(event.target.value)} />
        <button type="button" className={styles.holidayBtn} aria-expanded={holidayOpen} onClick={onToggleHoliday}>공휴일 설정 {cancelled > 0 && <span className={styles.holidayCount}>휴강 {cancelled}</span>}</button>
      </div>
      <div className={styles.stats} role="group" aria-label="진도 상태 필터">
        {stats.map(stat => <button type="button" key={stat.key} className={`${styles.stat} ${TONE_CLASS[stat.key]}`} aria-pressed={bucket === stat.key} onClick={() => toggleBucket(stat.key)}>
          <span className={`${styles.statNum} ${TONE_CLASS[stat.key]}`}>{stat.count}</span>
          <span><span className={styles.statLabel}>{stat.label}</span><span className={styles.statBar}><i className={stat.bar} style={{ width: total ? `${(stat.count / total) * 100}%` : '0%' }} /></span></span>
        </button>)}
      </div>
    </div>
    {uncovered.length > 0 && <p className={styles.warning}>{uncovered.join(', ')}년 공휴일 자료는 아직 등록되지 않았습니다. 계획을 적용하기 전에 휴강일을 확인해 주세요.</p>}
    {holidayOpen && (holidayPanel ?? <p className={styles.holidayEmpty}>이 기간에 등록된 공휴일이 없습니다.</p>)}
    {!columns.length ? <p className={styles.empty}>{weekNav ? '이 주에 표시할 수업일이 없습니다.' : '이 달에 표시할 수업일이 없습니다.'}</p> : <>
      <div className={styles.body}>
        <div className={`${styles.board} ${styles.desktopOnly}`}>
          <div style={{ minWidth: Math.max(720, 288 + columns.length * 36) }}>
            <div className={styles.gridHead}>
              <div>학생</div>
              <div className={styles.dates} style={{ gridTemplateColumns: `repeat(${columns.length}, minmax(0, 1fr))` }}>
                {columns.map(column => <div key={column.date} className={`${styles.dh} ${column.cancelled ? styles.dhHoli : ''} ${column.date === referenceDate ? styles.dhRef : ''}`} title={column.holidayName ? `${column.holidayName}${column.cancelled ? ' · 휴강' : ' · 수업'}` : column.makeup ? '보충 수업' : undefined}>
                  <span className={styles.dayNum}>{formatMonthDay(column.date)}</span>
                  <span className={styles.dayName}>{column.cancelled && column.holidayName ? column.holidayName : column.makeup ? '보충' : column.weekday}</span>
                  <span className={styles.dayKind}>{column.cancelled ? '휴강' : '수업'}</span>
                </div>)}
              </div>
              <div className={styles.statusHead}>상태</div>
            </div>
            {visible.map(row => {
              const presented = presentRow(row, columns, referenceDate, today);
              const pressed = selected?.id === row.id;
              return <div key={row.id} className={`${styles.row} ${presented.bucket === 'none' ? styles.rowDim : ''} ${pressed ? styles.rowSelected : ''}`} role="button" tabIndex={0} aria-pressed={pressed} onClick={() => choose(row.id)} onKeyDown={event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); choose(row.id); } }}>
                <SwatchRow row={row} presented={presented} columns={columns} referenceDate={referenceDate} markExams={Boolean(weekNav)} />
              </div>;
            })}
            {!visible.length && <p className={styles.empty}>{rows.length ? '선택한 조건에 맞는 학생이 없습니다.' : 'LMS에 등록된 학생이 없습니다.'}</p>}
          </div>
        </div>
        {selected && selectedView && <aside className={`${styles.panel} ${styles.desktopOnly}`} aria-label={`${selected.name} 진도 상세`}>
          <Detail row={selected} presented={selectedView} columns={columns} referenceDate={referenceDate} absenceTools={renderAbsenceTools?.(selected.id)} />
        </aside>}
      </div>
      <div className={styles.mobileList}>
        {visible.map(row => {
          const presented = presentRow(row, columns, referenceDate, today);
          return <button type="button" key={row.id} className={`${styles.card} ${sheetId === row.id ? styles.cardSelected : ''}`} aria-haspopup="dialog" aria-expanded={sheetId === row.id} onClick={() => choose(row.id)}>
            <div className={styles.cardTop}>
              <div className={styles.avatar} style={avatarPaint(row.name, presented.bucket === 'none')}>{givenName(row.name)}</div>
              <div className={styles.whoMeta}><div className={styles.name}>{row.name}</div><div className={styles.className}>{[row.group || '반 미등록', presented.displayCourse].filter(Boolean).join(' · ')}</div></div>
              <span className={`${styles.chip} ${TONE_CLASS[presented.bucket]}`}>{presented.difference === null ? presented.word === '확인' ? '확인' : '미기록' : formatDelta(presented.difference)}</span>
            </div>
            <TrackView columns={columns} presented={presented} referenceDate={referenceDate} actualDate={row.actualDate} expected={row.expected} actualTime={row.actualTime} bookTime={row.bookTime} />
            <Heatmap columns={columns} presented={presented} row={row} markExams={Boolean(weekNav)} />
            <ProgressCaption label={row.progressLabel} />
            <ExamLine exams={row.exams} />
          </button>;
        })}
        {!visible.length && <p className={styles.empty}>{rows.length ? '선택한 조건에 맞는 학생이 없습니다.' : 'LMS에 등록된 학생이 없습니다.'}</p>}
      </div>
    </>}
    {sheetRow && sheetView && <>
      <button type="button" className={styles.backdrop} aria-label="상세 닫기" onClick={() => setSheetId(null)} />
      <div ref={dialogRef} className={styles.sheet} role="dialog" aria-modal="true" aria-label={`${sheetRow.name} 진도 상세`} tabIndex={-1}>
        <div className={styles.handle} />
        <Detail row={sheetRow} presented={sheetView} columns={columns} referenceDate={referenceDate} sheet onClose={() => setSheetId(null)} absenceTools={renderAbsenceTools?.(sheetRow.id)} />
        <button type="button" className={styles.confirm} onClick={() => setSheetId(null)}>확인</button>
      </div>
    </>}
  </section>;
}
