'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { NotebookPen, X } from 'lucide-react';
import { categoryLabel, worklogPeriodLabel, worklogStudent, type WorklogEntry, type WorklogInput, type WorklogScope } from '@/lib/director-worklog';
import { getWeekKey, koreanDateStr } from '@/lib/utils';
import type { Student } from '@/lib/types';
import { WorklogDetail, worklogApi, worklogEntryInput, type WorklogList } from './worklog-panel';
import { NotePeriodFields, periodForDate, safePeriodRange, scopeName } from './note-period-fields';
import MonthWeekPicker from '@/components/MonthWeekPicker';
import styles from './worklog.module.css';

const titleFromNote = (content: string) => content.trim().replace(/\s+/g, ' ').slice(0, 50);
type NotesProps = { students: Student[]; initialStudentId?: string; initialWeek?: string };
type ListScope = WorklogScope | 'all';
const scopes: ListScope[] = ['daily', 'weekly', 'monthly', 'all'];
const blankInput = (student?: Student): WorklogInput => ({ category: 'student-note', date: koreanDateStr(), scope: 'daily', period: koreanDateStr(), title: '', content: '', author: '', group: student?.classGroup || '', studentId: student?.id, studentName: student?.name || '', audience: student ? undefined : 'all-students', amount: null });

export function StudentNotesPanel(props: NotesProps) {
  return <NotesWorkspace {...props} />;
}

export function StudentNotesDialog({ students, initialStudentId = '', initialWeek, onClose }: NotesProps & { onClose: () => void }) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const headingId = useId();
  useEffect(() => {
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement as HTMLElement | null;
    const previousOverflow = document.body.style.overflow;
    dialog?.showModal();
    document.body.style.overflow = 'hidden';
    return () => {
      dialog?.close();
      document.body.style.overflow = previousOverflow;
      if (previousFocus?.isConnected) previousFocus.focus({ preventScroll: true });
    };
  }, []);
  return <dialog ref={dialogRef} className={styles.notesPopup} aria-labelledby={headingId} onCancel={event => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }}>
    <header className={styles.notesPopupHeader}><div><h2 id={headingId}>학생 특이사항</h2><p>전체 학생 공통 기록과 학생별 기록을 남길 수 있습니다.</p></div><button type="button" onClick={onClose} aria-label="특이사항 팝업 닫기"><X size={20} /></button></header>
    <div className={styles.notesPopupBody}><NotesWorkspace students={students} initialStudentId={initialStudentId} initialWeek={initialWeek} /></div>
  </dialog>;
}

function NotesWorkspace({ students, initialStudentId = '', initialWeek }: NotesProps) {
  const [studentId, setStudentId] = useState(initialStudentId);
  const student = students.find(item => item.id === studentId);
  const [input, setInput] = useState(() => blankInput(students.find(item => item.id === initialStudentId)));
  const [editing, setEditing] = useState<WorklogEntry | null>(null);
  const [scope, setScope] = useState<ListScope>('weekly');
  const [period, setPeriod] = useState(() => initialWeek || getWeekKey(new Date()));
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<WorklogList | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [selected, setSelected] = useState<WorklogEntry | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const requestRef = useRef<{ key: string; id: string } | null>(null);
  const range = scope === 'all' ? null : safePeriodRange(scope, period);
  const query = scope !== 'all' && !range ? null : new URLSearchParams({ studentOnly: 'true', ...(studentId ? { studentId } : {}), search, archived: String(archived), page: String(page), ...(range ? { start: range.start, end: range.end } : {}) }).toString();
  useEffect(() => {
    if (query === null) return;
    let active = true;
    worklogApi<WorklogList>(`?${query}`).then(result => { if (active) { setData(result); setPage(result.page); setError(''); } })
      .catch(reason => { if (active) { setError(reason.message); setData(null); } });
    return () => { active = false; };
  }, [query, refresh]);

  function clearList() { setData(null); setError(''); setPage(0); }
  function reload() { setData(null); setError(''); setRefresh(value => value + 1); }
  function resetForm() { setEditing(null); requestRef.current = null; setInput(value => ({ ...blankInput(student), date: value.date, scope: value.scope || 'daily', period: value.period ?? value.date, author: value.author })); }
  function chooseStudent(id: string) {
    setStudentId(id); setEditing(null); requestRef.current = null; setInput(blankInput(students.find(item => item.id === id))); setMessage(''); clearList();
  }
  function chooseScope(next: ListScope) {
    const today = koreanDateStr();
    const anchor = range && (today < range.start || today > range.end) ? range.start : today;
    setScope(next); setPeriod(next === 'all' ? '' : periodForDate(next, anchor)); clearList();
  }
  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (!input.content.trim()) { setMessage('특이사항을 입력해 주세요.'); return; }
    if (!safePeriodRange(input.scope || 'daily', input.period ?? input.date)) { setMessage('적용 날짜와 기간을 확인해 주세요.'); return; }
    setBusy(true); setMessage('');
    const linked = { ...input, title: input.title.trim() || titleFromNote(input.content), studentId: student?.id || '', studentName: student?.name || '', group: student?.classGroup || '', audience: student ? undefined : 'all-students' as const };
    const key = JSON.stringify(linked);
    if (!requestRef.current || requestRef.current.key !== key) requestRef.current = { key, id: `w-${crypto.randomUUID()}` };
    try {
      await worklogApi('', { action: editing ? 'update' : 'create', id: editing?.id || requestRef.current.id, revision: editing?.revision, input: linked });
      setMessage(editing ? '기록을 수정했습니다.' : student ? `${student.name} 학생의 특이사항을 저장했습니다.` : '전체 학생 공통 특이사항을 저장했습니다.');
      setScope(input.scope || 'daily'); setPeriod(input.period ?? input.date); setSearch(''); setArchived(false); setPage(0); resetForm(); reload();
    } catch (reason) { setMessage((reason as Error).message); } finally { setBusy(false); }
  }
  function editEntry(entry: WorklogEntry) {
    const linkedStudent = worklogStudent(entry, students);
    if (!linkedStudent && entry.audience !== 'all-students') return;
    setStudentId(linkedStudent?.id || ''); setEditing(entry);
    setInput({ ...worklogEntryInput(entry), scope: entry.scope || 'daily', period: entry.period || entry.date, title: entry.title === titleFromNote(entry.content) ? '' : entry.title });
    setMessage(''); clearList();
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
  }
  async function changeArchive(entry: WorklogEntry) {
    setBusy(true); setMessage('');
    try {
      await worklogApi('', { action: entry.archived ? 'restore' : 'archive', id: entry.id, revision: entry.revision });
      if (editing?.id === entry.id) resetForm();
      setMessage(entry.archived ? '기록을 복원했습니다.' : '보관함으로 옮겼습니다. 보관함에서 다시 복원할 수 있습니다.'); reload();
    } catch (reason) { setMessage((reason as Error).message); } finally { setBusy(false); }
  }
  return <div className={styles.manager}>
    <label className={styles.studentPicker}>기록 대상<select value={studentId} disabled={busy} onChange={event => chooseStudent(event.target.value)}><option value="">전체 학생 · 공통 기록</option>{[...students].sort((a, b) => a.name.localeCompare(b.name, 'ko') || a.id.localeCompare(b.id)).map(item => <option key={item.id} value={item.id}>{item.name} · {item.classGroup || '반 미지정'}{item.grade ? ` · ${item.grade}` : ''}</option>)}</select></label>
    {message && <p role="status" className={styles.message}>{message}</p>}
    <form ref={formRef} className={styles.panel} onSubmit={save}>
      <div className={styles.formHeading}><h2><NotebookPen size={19} />{student ? `${student.name} · 특이사항` : '전체 학생 · 공통 특이사항'} {editing ? '수정' : '기록'}</h2>{editing && <button type="button" disabled={busy} onClick={resetForm}>수정 취소</button>}</div>
      <fieldset disabled={busy} className={styles.formFields}>
        <div className={styles.notePeriodFields}><NotePeriodFields value={input} onChange={setInput} /></div>
        <label>특이사항<textarea required rows={4} maxLength={2000} value={input.content} placeholder={student ? '수업 중 있었던 일, 결석 사유, 학습 태도·능력 변화를 적어 주세요.' : '전체 학생에게 공통으로 적용되는 특이사항을 적어 주세요.'} onChange={event => setInput({ ...input, content: event.target.value })} /></label>
        <div className={styles.formFooter}><p>{student ? '선택한 학생의 기록으로 누적됩니다.' : '공통 기록 한 건으로 저장되며 모든 학생의 특이사항 내역에 표시됩니다.'}</p><button className={styles.primary} disabled={busy}>{busy ? '처리 중…' : editing ? '수정 저장' : '특이사항 저장'}</button></div>
        <details className={styles.noteOptions}><summary>작성자·제목 수정 (선택)</summary><div className={styles.formGrid}>
          <label>작성자<input maxLength={40} value={input.author} placeholder="미입력 시 관리자" onChange={event => setInput({ ...input, author: event.target.value })} /></label>
          <label className={styles.noteTitle}>제목<input maxLength={100} value={input.title} placeholder="미입력 시 내용으로 자동 생성" onChange={event => setInput({ ...input, title: event.target.value })} /></label>
        </div></details>
      </fieldset>
    </form>
    <section className={styles.panel}>
      <div className={styles.listHeading}><div><h2>{student ? student.name : '전체 학생'} · {scope === 'all' ? '전체' : scopeName(scope)} 내역 {data && <span className={styles.count}>{data.total}건{archived && ' · 보관함'}</span>}</h2><p>{student ? '학생별 기록과 전체 학생 공통 기록을 함께 보여줍니다.' : '전체 학생의 개별 기록과 공통 기록을 모았습니다.'}</p></div><button type="button" disabled={busy} onClick={reload}>새로고침</button></div>
      <div className={styles.notePeriodControls}>
        <div className={styles.periodButtons} role="group" aria-label="내역 조회 단위">{scopes.map(item => <button type="button" key={item} aria-pressed={scope === item} onClick={() => chooseScope(item)}>{item === 'all' ? '전체' : scopeName(item)}</button>)}</div>
        {scope === 'weekly' ? <div className={styles.noteWeekFilter}><MonthWeekPicker label="조회 주차" monthLabel="조회 월" value={period} onChange={next => { setPeriod(next); clearList(); }} /></div> : scope !== 'all' && <label>조회 {scope === 'monthly' ? '월' : '날짜'}<input type={scope === 'monthly' ? 'month' : 'date'} value={period} onChange={event => { setPeriod(event.target.value); clearList(); }} /></label>}
      </div>
      <p className={styles.periodSummary}>{scope === 'all' ? '전체 기간의 누적 기록' : range ? `${range.start}${range.start !== range.end ? ` ~ ${range.end}` : ''}${scope === 'weekly' ? ' · 토요일~금요일' : ''}` : '조회할 날짜와 기간을 선택해 주세요.'}<br />{scope !== 'all' && '선택한 기간에 해당하는 일간·주간·월간 기록을 함께 보여줍니다.'}</p>
      <details className={styles.noteOptions}><summary>기록 검색·보관함{(search || archived) && ' · 조회 조건 적용 중'}</summary><div className={styles.filters}>
        <label className={styles.search}>검색<input value={search} placeholder="학생 · 제목 · 내용 검색" onChange={event => { setSearch(event.target.value); clearList(); }} /></label>
        <label className={styles.check}><input type="checkbox" checked={archived} onChange={event => { setArchived(event.target.checked); clearList(); }} />보관함 보기</label>
      </div></details>
      {error && <p role="alert" className={styles.failed}>{error}</p>}
      {!data && !error && query !== null && <p role="status" className={styles.empty}>학생 기록을 불러오는 중…</p>}
      {data?.total === 0 && <p className={styles.empty}>{archived ? '보관한 기록이 없습니다.' : '해당 기간과 조회 조건에 맞는 기록이 없습니다.'}</p>}
      <div className={`${styles.entries} ${styles.studentTimeline}`}>{data?.entries.map(entry => <article key={entry.id}>
        <button type="button" className={styles.entryMain} onClick={() => setSelected(entry)}><span>{worklogPeriodLabel(entry)}</span><strong>{entry.audience === 'all-students' ? '전체 학생 · 공통' : entry.studentName} <small>{entry.audience === 'all-students' ? categoryLabel(entry.category) : `${entry.group || '반 미지정'} · ${categoryLabel(entry.category)}`}</small></strong><p>{entry.content || entry.title}</p><small>{entry.author} · 상세 보기 →</small></button>
        <div className={styles.entryActions}><button type="button" disabled={busy || archived || (entry.audience !== 'all-students' && !worklogStudent(entry, students))} title={entry.audience !== 'all-students' && !worklogStudent(entry, students) ? '현재 학생 명단과 연결되지 않은 이전 기록입니다.' : undefined} onClick={() => editEntry(entry)}>수정</button><button type="button" disabled={busy} onClick={() => void changeArchive(entry)}>{archived ? '복원' : '보관'}</button></div>
      </article>)}</div>
      {data && data.total > 20 && <nav className={styles.pager} aria-label="학생 누적 기록 페이지"><button disabled={data.page === 0} onClick={() => { setPage(data.page - 1); setData(null); }}>이전</button><span>{data.page + 1} / {Math.ceil(data.total / 20)}</span><button disabled={(data.page + 1) * 20 >= data.total} onClick={() => { setPage(data.page + 1); setData(null); }}>다음</button></nav>}
    </section>
    {selected && <WorklogDetail entry={selected} onClose={() => setSelected(null)} />}
  </div>;
}
