'use client';

import { examLabel } from '@/lib/exam-schedule';
import { formatWeekRange, mondayOf, shiftWeek, weekClassDays, type WeekClassDay, type WeekStudent } from '@/lib/weekly-schedule';
import type { HolidayDecision } from '@/lib/course-progress';
import styles from './weekly-schedule.module.css';

function addDay(date: string, count: number) {
  const next = new Date(`${date}T12:00:00`);
  next.setDate(next.getDate() + count);
  return `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-${String(next.getDate()).padStart(2, '0')}`;
}

export default function WeeklySchedule({ monday, today, rows, holidayDecisions, onWeekChange }: {
  monday: string;
  today: string;
  rows: WeekStudent[];
  holidayDecisions: Record<string, HolidayDecision>;
  onWeekChange: (monday: string) => void;
}) {
  const days = weekClassDays(monday, today, rows, holidayDecisions);
  const exams = rows.flatMap(row => row.exams.filter(exam => exam.date && exam.date >= monday && exam.date <= addDay(monday, 6)).map(exam => `${row.name} ${examLabel(exam)}`));
  const classCount = days.filter(day => !day.cancelled).length;
  const closedCount = days.filter(day => day.cancelled).length;
  return <section className={styles.wrap} aria-label="주간 일정">
    <div className={styles.bar}>
      <div className={styles.nav}>
        <button type="button" className={styles.iconBtn} aria-label="이전 주" onClick={() => onWeekChange(shiftWeek(monday, -1))}>‹</button>
        <div>
          <div className={styles.title}>{formatWeekRange(monday)}</div>
          <div className={styles.sub}>수업 {classCount}일{closedCount ? ` · 휴강 ${closedCount}일` : ''}</div>
        </div>
        <button type="button" className={styles.iconBtn} aria-label="다음 주" onClick={() => onWeekChange(shiftWeek(monday, 1))}>›</button>
      </div>
      <button type="button" className={styles.todayBtn} onClick={() => onWeekChange(mondayOf(today))}>이번 주</button>
    </div>
    {exams.length > 0 && <p className={styles.summary}>이번 주 시험 · {exams.join(' · ')}</p>}
    {days.length === 0 ? <p className={styles.empty}>이 주에 예정된 수업일이 없습니다.</p> : <div className={styles.days}>
      {days.map(day => <DayCard key={day.date} day={day} />)}
    </div>}
  </section>;
}

function DayCard({ day }: { day: WeekClassDay }) {
  const kind = day.cancelled ? '휴강' : day.makeup ? '보충' : '수업';
  return <article className={`${styles.day} ${day.today ? styles.dayToday : ''} ${day.cancelled ? styles.dayClosed : ''}`} aria-label={`${day.date} ${day.weekday} ${kind}`}>
    <header className={styles.head}>
      <span className={styles.dow}>{day.weekday}</span>
      <span className={styles.date}>{Number(day.date.slice(8))}</span>
      <span className={`${styles.kind} ${day.cancelled ? styles.kindClosed : day.makeup ? styles.kindMakeup : ''}`}>{day.holidayName && day.cancelled ? day.holidayName : kind}</span>
    </header>
    <ul className={styles.students}>
      {day.students.map(student => <li key={student.id} className={student.state === 'absence' ? styles.absence : student.state === 'holiday' ? styles.closedStudent : undefined}>
        <div><b>{student.name}</b>{student.group && <span className={styles.group}>{student.group}</span>}</div>
        <p>{student.note}</p>
        <p className={student.progressLabel.includes('승인 대기') ? styles.pendingBook : styles.book}>{student.progressLabel}</p>
        {student.exams.map(exam => <span key={exam} className={styles.exam}>{exam}</span>)}
      </li>)}
    </ul>
  </article>;
}
