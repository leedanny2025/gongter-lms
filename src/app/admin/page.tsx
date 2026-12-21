'use client';

import { useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { ArrowUpRight, CalendarCheck, BookOpen, ClipboardCheck, Gamepad2, NotebookPen, Search } from 'lucide-react';
import { useStore } from '@/lib/store';
import { useSelectedWeek } from '@/lib/use-selected-week';
import { getLearningWeekRange, koreanDateStr } from '@/lib/utils';
import { dashboardAttendance, dashboardMakeupNeeds } from '@/lib/dashboard-attendance';
import { homeworkReceivedDate } from '@/lib/homework-dates';
import { proposedStudentLevelNumbers, studentLevelNumbers } from '@/lib/student-level-numbering';
import type { TestRecord } from '@/lib/types';
import WeekSelector from '@/components/WeekSelector';
import MakeupPlanDialog from '@/components/MakeupPlanDialog';
import { formatMakeupDuration, makeupHourSlots, makeupHoursSummary } from '@/lib/makeup-hours';
import DashboardNotesByDate from '@/components/admin/DashboardNotesByDate';
import styles from './dashboard.module.css';

const DashboardDetails = dynamic(() => import('@/components/admin/DashboardDetails'), { loading: () => <p>상세 화면을 불러오는 중…</p> });
const StudentNotesDialog = dynamic(() => import('./reports/director/student-notes-panel').then(module => module.StudentNotesDialog), { ssr: false });
const WorklogManager = dynamic(() => import('./reports/director/worklog-panel').then(module => module.WorklogManager), { loading: () => <p>기록 화면을 불러오는 중…</p> });
const completed = (status: string) => ['confirmed', 'approved'].includes(status);
const latest = (records: TestRecord[]) => [...records].sort((a, b) => b.date.localeCompare(a.date) || (b.submittedAt || '').localeCompare(a.submittedAt || ''))[0];
const scoreLabel = (record?: TestRecord) => !record ? '기록 없음' : record.score === null ? '점수 대기' : `${record.score} / ${record.maxScore}`;

function ScoreIndicator({ record, href }: { record?: TestRecord; href: string }) {
  if (!record) return <Link href={href} className={styles.noRecord}>기록 없음</Link>;
  const validScore = record.score !== null && Number.isFinite(record.score) && record.maxScore > 0;
  const percent = validScore ? Math.min(100, Math.max(0, record.score! / record.maxScore * 100)) : 0;
  return <Link href={href} className={styles.scoreIndicator}>
    <span className={styles.scoreHeading}><strong className={styles.scoreBadge}>{scoreLabel(record)}</strong>{record.status === 'pending' && <span className={styles.pendingBadge}>승인 대기</span>}</span>
    {validScore && <span className={styles.scoreTrack} role="meter" aria-label={`${record.subject} 점수 비율`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)} aria-valuetext={scoreLabel(record)}><span style={{ width: `${percent}%` }} /></span>}
    <small title={record.subject}>{record.subject}</small>
  </Link>;
}

export default function AdminDashboard() {
  const { state } = useStore();
  const levelNumbers = studentLevelNumbers(state.students);
  const proposedNumbers = proposedStudentLevelNumbers(state.students);
  const [week, setWeek] = useSelectedWeek();
  const [query, setQuery] = useState('');
  const [group, setGroup] = useState('');
  const [details, setDetails] = useState(false);
  const [selectedMakeupStudentId, setSelectedMakeupStudentId] = useState<string | null>(null);
  const [notes, setNotes] = useState<{ studentId?: string } | null>(null);
  const [notesRefreshKey, setNotesRefreshKey] = useState(0);
  const [worklogOpen, setWorklogOpen] = useState(false);
  const [makeupScope, setMakeupScope] = useState<'week' | 'month'>('week');
  const [makeupMonth, setMakeupMonth] = useState(() => koreanDateStr().slice(0, 7));
  const range = getLearningWeekRange(week);
  const today = koreanDateStr();
  const inWeek = (date: string) => date >= range.start && date <= range.end;
  const students = state.students.filter(s => !group || s.classGroup === group);
  const ids = new Set(students.map(s => s.id));
  const homework = state.dayHomeworks.filter(h => ids.has(h.studentId) && inWeek(h.expectedSubmitDate || homeworkReceivedDate(h)) && h.status !== 'no_hw');
  const tests = state.testRecords.filter(t => ids.has(t.studentId) && inWeek(t.date));
  const quizzes = tests.filter(t => t.kind === 'quiz-practice');
  const regularTests = tests.filter(t => !t.kind);
  const attendance = state.attendanceRecords.filter(a => ids.has(a.studentId) && inWeek(a.date));
  const makeupNeeds = dashboardMakeupNeeds(students, state.attendanceRecords, range.start, range.end, today, makeupMonth);
  const [makeupYear, makeupMonthNumber] = makeupNeeds.month.split('-').map(Number);
  const monthEnd = new Date(Date.UTC(makeupYear, makeupMonthNumber, 0)).toISOString().slice(0, 10);
  const makeupByStudent = new Map(students.map(student => [student.id, {
    week: makeupHoursSummary(makeupHourSlots(student, state.attendanceRecords, state.makeupRequests, range.start, range.end, today)),
    month: makeupHoursSummary(makeupHourSlots(student, state.attendanceRecords, state.makeupRequests, `${makeupNeeds.month}-01`, monthEnd, today)),
  }]));
  const studentsWithMakeup = makeupNeeds.rows.map(row => ({ ...row,
    weeklyRemaining: makeupByStudent.get(row.studentId)?.week.remaining || 0,
    monthlyRemaining: makeupByStudent.get(row.studentId)?.month.remaining || 0,
  })).filter(row => row.weeklyRemaining > 0 || row.monthlyRemaining > 0).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const weeklyRemaining = [...makeupByStudent.values()].reduce((sum, item) => sum + item.week.remaining, 0);
  const monthlyRemaining = [...makeupByStudent.values()].reduce((sum, item) => sum + item.month.remaining, 0);
  const monthlyWaived = [...makeupByStudent.values()].reduce((sum, item) => sum + item.month.waived, 0);
  const monthlyAssignment = [...makeupByStudent.values()].reduce((sum, item) => sum + item.month.assignment, 0);
  const monthlyCompleted = [...makeupByStudent.values()].reduce((sum, item) => sum + item.month.completed, 0);
  const selectedMakeupStudent = state.students.find(student => student.id === selectedMakeupStudentId);
  const presentToday = new Set(state.attendanceRecords.filter(a => ids.has(a.studentId) && a.date === today && a.status !== 'absent').map(a => a.studentId)).size;
  const lateToday = new Set(state.attendanceRecords.filter(a => ids.has(a.studentId) && a.date === today && a.status === 'late').map(a => a.studentId)).size;
  const pendingHomework = homework.filter(h => ['pending', 'submitted'].includes(h.status));
  const overdue = homework.filter(h => h.expectedSubmitDate && h.expectedSubmitDate < today && !['submitted', 'confirmed', 'approved'].includes(h.status));
  const dueToday = homework.filter(h => h.expectedSubmitDate === today && !['submitted', 'confirmed', 'approved'].includes(h.status));
  const pendingTests = regularTests.filter(t => t.status === 'pending');
  const pendingProgress = tests.filter(t => t.kind === 'course-progress' && t.status === 'pending');
  const makeup = state.makeupRequests.filter(m => ids.has(m.studentId) && m.status === 'pending' && (m.week === week || inWeek(m.makeupDate)));
  const alerts = [
    { label: '숙제 확인', count: pendingHomework.length, href: '/admin/homework', text: '등록·완료 승인 대기' },
    { label: '기한 지난 숙제', count: overdue.length, href: '/admin/homework', text: '제출 여부 확인' },
    { label: '시험 확인', count: pendingTests.length, href: '/admin/tests', text: '점수 승인 대기' },
    { label: '진도 확인', count: pendingProgress.length, href: '/admin/progress', text: '학생 진도 승인 대기' },
    { label: '보충 요청', count: makeup.length, href: '/admin/attendance', text: '일정 승인 대기' },
  ].filter(item => item.count > 0);
  const rows = students.filter(s => `${s.name} ${s.grade} ${levelNumbers.get(s.id) || proposedNumbers.get(s.id) || ''}`.includes(query.trim())).sort((a, b) => a.name.localeCompare(b.name, 'ko'));
  const cards = [
    { label: '오늘 출석', value: `${presentToday}명`, note: `${today.slice(5).replace('-', '/')} · 지각 ${lateToday}명 포함`, icon: CalendarCheck, href: '/admin/attendance' },
    { label: '숙제 완료', value: `${homework.filter(h => completed(h.status)).length} / ${homework.length}`, note: `선택 주 제출 예정 · 오늘 미제출 ${dueToday.length}건`, icon: BookOpen, href: '/admin/homework' },
    { label: '시험 기록', value: `${regularTests.length}건`, note: `선택 주 · 승인 대기 ${pendingTests.length}건`, icon: ClipboardCheck, href: '/admin/tests' },
    { label: '퀴즈 학습', value: `${quizzes.length}회`, note: `선택 주 · 참여 학생 ${new Set(quizzes.map(q => q.studentId)).size}명`, icon: Gamepad2, href: '/admin/practice' },
  ];

  const notesButton = <button type="button" className={styles.notesQuickButton} aria-label="학생 특이사항 열기" aria-haspopup="dialog" aria-expanded={!!notes} onClick={() => setNotes({})}><NotebookPen size={17} aria-hidden="true" />학생 특이사항</button>;
  const worklogButton = <button type="button" className={styles.back} aria-controls="dashboard-worklog" aria-expanded={worklogOpen} onClick={() => setWorklogOpen(open => !open)}><NotebookPen size={16} aria-hidden="true" />전체 기록 {worklogOpen ? '닫기' : '작성'}</button>;
  const notesDialog = notes && <StudentNotesDialog key={notes.studentId || 'select-student'} students={state.students} initialStudentId={notes.studentId} initialWeek={week} onClose={() => { setNotes(null); setNotesRefreshKey(value => value + 1); }} />;
  if (details) return <div className={styles.page}><div className={styles.detailsActions}><button className={styles.back} onClick={() => setDetails(false)}>← 한눈에 보기</button>{notesButton}</div><DashboardDetails />{notesDialog}</div>;
  return <div className={styles.page}>
    <header className={styles.header}><div><span className={styles.eyebrow}>공터 영어 · 학습 관리</span><h1>대시보드</h1><p>학생들의 학습 현황과 확인할 일을 한눈에 살펴보세요.</p><Link href="/admin/reports/director" style={{ color: '#4f46e5', fontSize: 13, fontWeight: 700 }}>원장님께 주간·월간 보고서 제출하기 →</Link></div><div className={styles.headerActions}><Link href="/admin/notices" className={styles.back}>일정·공지 <CalendarCheck size={16} /></Link>{notesButton}{worklogButton}<button className={styles.back} onClick={() => setDetails(true)}>상세 관리 열기 <ArrowUpRight size={16} /></button></div></header>
    <section className={`${styles.panel} ${styles.recordPanel}`} aria-labelledby="dashboard-worklog-title"><div className={styles.sectionTitle}><div><h2 id="dashboard-worklog-title">전체 특이사항·기록</h2><p>날짜를 선택하면 그날 적용되는 학생별·전체 학생 공통 특이사항을 확인할 수 있습니다.</p></div><div className={styles.recordActions}><button type="button" className={styles.notesQuickButton} onClick={() => setNotes({})}>전체 학생 공통 특이사항</button>{worklogButton}</div></div><DashboardNotesByDate refreshKey={notesRefreshKey} /></section>
    {worklogOpen && <section id="dashboard-worklog" className={styles.worklogSection} aria-label="전체 업무 기록 작성과 조회"><WorklogManager students={state.students} /></section>}
    <div className={styles.toolbar}><WeekSelector week={week} onChange={setWeek} /><label className={styles.group}>반 선택<select value={group} onChange={e => setGroup(e.target.value)}><option value="">전체 반</option>{[...new Set(state.students.map(s => s.classGroup))].filter(Boolean).sort().map(g => <option key={g}>{g}</option>)}</select></label></div>
    <div className={styles.cards}>{cards.map(({ label, value, note, icon: Icon, href }) => <Link className={styles.card} href={href} key={label}><div className={styles.cardTitle}><Icon size={19} /><span>{label}</span><ArrowUpRight size={15} /></div><strong>{value}</strong><small>{note}</small></Link>)}</div>
    <section className={styles.panel}><div className={styles.sectionTitle}><div><h2>보충 필요 시간</h2><p>지난 예정 수업일의 결석 기준 · 결석 1일당 2시간 · 공휴일·등록 전 제외</p></div><label className={styles.makeupMonth}>조회 월<input type="month" aria-label="보충 조회 월" min="2000-01" max="2099-12" value={makeupMonth} onChange={event => { if (/^20\d{2}-(0[1-9]|1[0-2])$/.test(event.target.value)) setMakeupMonth(event.target.value); }} /></label></div>
      <div className={styles.makeupTotals}><div><span>선택 주 · 남은 수업 보충</span><strong>{formatMakeupDuration(weeklyRemaining)}</strong><small>총 {formatMakeupDuration(makeupNeeds.weeklyHours)} · 결석 {makeupNeeds.weeklyAbsentDays}일</small></div><div><span>{Number(makeupNeeds.month.slice(5))}월 · 남은 수업 보충</span><strong>{formatMakeupDuration(monthlyRemaining)}</strong><small>총 {formatMakeupDuration(makeupNeeds.monthlyHours)} · 완료 {formatMakeupDuration(monthlyCompleted)} · 과제 대체 중 {formatMakeupDuration(monthlyAssignment)} · 소멸 {formatMakeupDuration(monthlyWaived)} · 결석 {makeupNeeds.monthlyAbsentDays}일</small></div></div>
      {studentsWithMakeup.length > 0 ? <div className={styles.makeupStudents}>{studentsWithMakeup.map(row => <button type="button" onClick={() => { setMakeupScope(row.weeklyRemaining > 0 ? 'week' : 'month'); setSelectedMakeupStudentId(row.studentId); }} key={row.studentId}><strong>{row.name.trim()}</strong><span>주 {formatMakeupDuration(row.weeklyRemaining)}</span><span>월 {formatMakeupDuration(row.monthlyRemaining)}</span></button>)}</div> : <p className={styles.empty}>이 기간에 보충이 필요한 학생이 없습니다.</p>}
    </section>
    <section className={styles.panel}><div className={styles.sectionTitle}><h2>먼저 확인해 주세요</h2><span>선택 주 기준</span></div>{alerts.length ? <div className={styles.alerts}>{alerts.map(item => <Link href={item.href} className={styles.alert} key={item.label}><div><strong>{item.label}</strong><small>{item.text}</small></div><b>{item.count}<span>건</span></b><ArrowUpRight size={16} /></Link>)}</div> : <p className={styles.empty}>선택한 주에 확인을 기다리는 항목이 없습니다.</p>}</section>
    <section className={styles.panel}><div className={styles.sectionTitle}><div><h2>학생별 학습 현황 <span>{rows.length}명</span></h2><p>{range.label} · 시험과 퀴즈는 가장 최근 기록 · 특이사항은 학생 이름 아래에서 확인</p></div><label className={styles.search}><Search size={17} /><input aria-label="학생 이름 검색" placeholder="학생 이름 검색" value={query} onChange={e => setQuery(e.target.value)} /></label></div>
      <div className={styles.attendanceLegend}><span><i className={styles.legendPresent} />출석·지각</span><span><i className={styles.legendAbsent} />결석(지난 수업일 미기록 포함)</span><span><i className={styles.legendMakeup} />보충</span><span><i />오늘·예정</span><span>공휴일·등록 전 제외</span></div><div className={styles.tableWrap}><table><caption className={styles.srOnly}>선택 주의 학생별 출석, 보충 필요 시간, 숙제, 시험, 퀴즈 및 현재 보유 달러</caption><thead><tr><th>학생</th><th>출석</th><th>보충 필요</th><th>숙제</th><th>시험</th><th>연습 퀴즈</th><th>보유 달러</th></tr></thead><tbody>{rows.map(student => {
        const hw = homework.filter(h => h.studentId === student.id);
        const att = attendance.filter(a => a.studentId === student.id);
        const attendanceProgress = dashboardAttendance(range.start, range.end, student.scheduleDays, att, today, student.joinedAt);
        const makeupSummary = makeupByStudent.get(student.id)!.week;
        const monthMakeupSummary = makeupByStudent.get(student.id)!.month;
        const test = latest(regularTests.filter(t => t.studentId === student.id));
        const quiz = latest(quizzes.filter(t => t.studentId === student.id));
        const pending = hw.filter(h => ['pending', 'submitted'].includes(h.status)).length;
        const done = hw.filter(h => completed(h.status)).length;
        const missed = hw.filter(h => ['missed', 'rejected'].includes(h.status)).length;
        const ongoing = hw.length - done - pending - missed;
        const homeworkSummary = `완료 ${done}, 확인 대기 ${pending}, 진행 중 ${ongoing}, 미이행·반려 ${missed}`;
        return <tr key={student.id}><th scope="row"><strong>{student.name}</strong>{(levelNumbers.get(student.id) || proposedNumbers.get(student.id)) && <span style={{ display: 'inline-block', marginLeft: 6, padding: '3px 7px', borderRadius: 7, background: levelNumbers.has(student.id) ? '#eef2ff' : '#fffbeb', color: levelNumbers.has(student.id) ? '#3730a3' : '#92400e', fontSize: 11, fontWeight: 800 }}>{levelNumbers.get(student.id) || proposedNumbers.get(student.id)}{!levelNumbers.has(student.id) && ' · 미확정'}</span>}<small>{student.classGroup} · {student.grade}</small><button type="button" className={styles.studentNotesButton} aria-label={`${student.name} 특이사항 열기`} aria-haspopup="dialog" aria-expanded={notes?.studentId === student.id} onClick={() => setNotes({ studentId: student.id })}><NotebookPen size={13} aria-hidden="true" />특이사항</button></th><td><Link href="/admin/attendance" className={styles.attendanceProgress} aria-label={`${student.name} 출석 ${attendanceProgress.attended}/${attendanceProgress.scheduledCount}, 결석 ${attendanceProgress.absent}일. 출석 관리 열기`}>
          <span>{attendanceProgress.attended}/{attendanceProgress.scheduledCount} 출석</span>
          <span className={styles.attendanceSlots}>{attendanceProgress.slots.map(slot => {
            const label = slot.excludedReason || (slot.isMakeup && slot.status !== 'absent' ? '보충 출석' : slot.inferredAbsent ? '미기록 결석' : { present: '출석', late: '지각', absent: '결석', empty: '오늘·예정' }[slot.status]);
            return <span key={slot.date} className={styles.attendanceDay} title={`${slot.date} (${slot.day}) · ${label}`}><span className={`${styles.attendanceSlot} ${slot.status === 'absent' ? styles.slotAbsent : slot.isMakeup ? styles.slotMakeup : slot.status !== 'empty' ? styles.slotPresent : slot.excludedReason ? styles.slotExcluded : ''}`} aria-label={`${slot.day}요일 ${label}`}>{slot.excludedReason ? '–' : slot.status === 'empty' ? '' : slot.status === 'absent' ? '×' : slot.isMakeup ? '보' : '✓'}</span><span className={styles.dayLabel}>{slot.day}</span></span>;
          })}</span>
        {attendanceProgress.makeupSlots.length > 0 && <span className={styles.attendanceSlots}>{attendanceProgress.makeupSlots.map(slot => <span key={slot.date} className={styles.attendanceDay} title={`${slot.date} (${slot.day}) · 보충 출석`}><span className={`${styles.attendanceSlot} ${styles.slotMakeup}`} aria-label={`${slot.date} 보충 출석`}>보</span><span className={styles.dayLabel}>{slot.day}</span></span>)}</span>}</Link>{attendanceProgress.makeupCount > 0 && <small>보충 {attendanceProgress.makeupCount}일</small>}</td><td><button type="button" className={styles.makeupButton} onClick={() => { setMakeupScope(makeupSummary.remaining > 0 ? 'week' : 'month'); setSelectedMakeupStudentId(student.id); }} aria-label={`${student.name} 남은 보충 선택 주 ${formatMakeupDuration(makeupSummary.remaining)}, ${Number(makeupNeeds.month.slice(5))}월 ${formatMakeupDuration(monthMakeupSummary.remaining)}. 시간별 보충 계획 열기`}><strong>주 {formatMakeupDuration(makeupSummary.remaining)}</strong><small>월 {formatMakeupDuration(monthMakeupSummary.remaining)} · 선택해 관리</small></button></td><td><Link href="/admin/homework" className={styles.homeworkIndicator} aria-label={`${student.name} 숙제 ${homeworkSummary}. 숙제 관리 열기`}>
          <span className={styles.homeworkCount}>{hw.length ? <><strong>{done}</strong> / {hw.length} 완료</> : '등록된 숙제 없음'}</span>
          {hw.length > 0 && <><span className={styles.homeworkTrack} role="img" aria-label={homeworkSummary} title={homeworkSummary}>
            <span className={styles.homeworkDone} style={{ width: `${done / hw.length * 100}%` }} /><span className={styles.homeworkPending} style={{ width: `${pending / hw.length * 100}%` }} /><span className={styles.homeworkMissed} style={{ width: `${missed / hw.length * 100}%` }} />
          </span><span className={styles.homeworkLabels}>{done > 0 && <span className={styles.doneLabel}>완료 {done}</span>}{pending > 0 && <span className={styles.pendingLabel}>대기 {pending}</span>}{missed > 0 && <span className={styles.missedLabel}>미이행·반려 {missed}</span>}{ongoing > 0 && <span>진행 {ongoing}</span>}</span></>}
        </Link></td><td><ScoreIndicator record={test} href="/admin/tests" /></td><td><ScoreIndicator record={quiz} href="/admin/practice" />{quiz && <small>{quiz.date.slice(5).replace('-', '/')} 학습</small>}</td><td><Link href="/admin/dollars">${student.dollars}</Link></td></tr>;
      })}</tbody></table>{rows.length === 0 && <p className={styles.empty}>조건에 맞는 학생이 없습니다.</p>}</div>
    </section>
    <footer className={styles.footer}><span>더 자세한 기록과 수정은 각 관리 화면에서 확인하세요.</span><div><Link href="/admin/progress">진도 관리 →</Link><Link href="/admin/attitude">학습 태도 →</Link><Link href="/admin/reports">학습 리포트 →</Link></div></footer>
    {selectedMakeupStudent && <MakeupPlanDialog studentId={selectedMakeupStudent.id} start={makeupScope === 'week' ? range.start : `${makeupNeeds.month}-01`} end={makeupScope === 'week' ? range.end : monthEnd} monthly={makeupScope === 'month'} onClose={() => setSelectedMakeupStudentId(null)}>
      <div className={styles.makeupScope}><button type="button" aria-pressed={makeupScope === 'week'} onClick={() => setMakeupScope('week')}>선택 주</button><button type="button" aria-pressed={makeupScope === 'month'} onClick={() => setMakeupScope('month')}>{Number(makeupNeeds.month.slice(5))}월 전체</button></div>
    </MakeupPlanDialog>}
    {notesDialog}
  </div>;
}
