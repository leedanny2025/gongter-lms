'use client';

import Image from 'next/image';
import { useEffect, useRef, useState } from 'react';
import { Camera, ImagePlus, NotebookPen, Receipt, X } from 'lucide-react';
import { categoryLabel, validWorklogDate, worklogCategories, worklogPeriodLabel, type WorklogCategory, type WorklogEntry, type WorklogInput, type WorklogSnapshot } from '@/lib/director-worklog';
import { prepareReceiptImage } from '@/lib/receipt-image';
import { koreanDateStr } from '@/lib/utils';
import { reportRange } from '@/lib/director-report';
import type { Student } from '@/lib/types';
import { NotePeriodFields } from './note-period-fields';
import styles from './worklog.module.css';

export type WorklogList = { entries: WorklogEntry[]; total: number; page: number; activeTotal: number; latestDate: string | null; receiptCount: number; receiptTotal: number };
type UploadJob = { id: string; file: File; error?: string; input?: WorklogInput };
async function api<T>(query = '', body?: unknown): Promise<T> {
  const response = await fetch(`/api/director-worklog${query}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data as T;
}
const newId = () => `w-${crypto.randomUUID()}`;
const blankInput = (): WorklogInput => ({ category: 'consultation', date: koreanDateStr(), title: '', content: '', author: '', group: '', studentName: '', amount: null });
const entryInput = (entry: WorklogEntry): WorklogInput => ({ category: entry.category, date: entry.date, title: entry.title, content: entry.content, author: entry.author, group: entry.group, studentName: entry.studentName, studentId: entry.studentId, audience: entry.audience, scope: entry.scope, period: entry.period, amount: entry.amount });
export { api as worklogApi, entryInput as worklogEntryInput };

export function WorklogDetail({ entry, onClose }: { entry: WorklogSnapshot; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    const previous = document.activeElement as HTMLElement | null;
    dialog?.showModal();
    return () => { dialog?.close(); previous?.focus(); };
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-label="기록 상세 내용" onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><div><span>{categoryLabel(entry.category)} · {worklogPeriodLabel(entry)}</span><h2>{entry.title}</h2></div><button type="button" onClick={onClose} aria-label="상세 기록 닫기"><X size={20} /></button></header>
    <p className={styles.detailMeta}>{[entry.audience === 'all-students' ? '전체 학생 · 공통' : entry.studentName, entry.group || '전체 반', entry.author].filter(Boolean).join(' · ')}</p>
    {entry.category === 'receipt' && <strong className={styles.amount}>{entry.amount === null ? '금액 미입력' : `${entry.amount.toLocaleString('ko-KR')}원`}</strong>}
    <p className={styles.detailContent}>{entry.content || '기재된 내용이 없습니다.'}</p>
    {entry.attachment && <div className={styles.receiptImage}><Image unoptimized src={`/api/director-worklog/image?id=${encodeURIComponent(entry.id)}`} alt={`${entry.title} 영수증 사진`} width={1000} height={1400} style={{ width: '100%', height: 'auto' }} /><a href={`/api/director-worklog/image?id=${encodeURIComponent(entry.id)}`} target="_blank" rel="noreferrer">영수증 사진 크게 열기 ↗</a></div>}
  </dialog>;
}

export function ReportWorklog({ entries }: { entries: WorklogSnapshot[] }) {
  const [selected, setSelected] = useState<WorklogSnapshot | null>(null);
  const [page, setPage] = useState(0);
  if (!entries.length) return null;
  return <section className={styles.snapshot}>
    <header><div><h2>보고서에 포함된 누적 기록 <span>{entries.length}건</span></h2><p>PDF에는 핵심 내용을 요약하고, 전체 기록과 영수증 사진은 이곳에서 확인합니다.</p></div></header>
    <div className={styles.snapshotList}>{entries.slice(page * 5, page * 5 + 5).map(entry => <button type="button" key={entry.id} onClick={() => setSelected(entry)}><span>{worklogPeriodLabel(entry)} · {categoryLabel(entry.category)}</span><strong>{entry.audience === 'all-students' ? '전체 학생 · 공통 · ' : entry.studentName ? `${entry.studentName} · ` : ''}{entry.title}</strong><small>{entry.attachment ? '영수증 사진 · ' : ''}전체 내용 보기 →</small></button>)}</div>
    {entries.length > 5 && <nav className={styles.pager} aria-label="포함 기록 페이지"><button disabled={page === 0} onClick={() => setPage(page - 1)}>이전</button><span>{page + 1} / {Math.ceil(entries.length / 5)}</span><button disabled={(page + 1) * 5 >= entries.length} onClick={() => setPage(page + 1)}>다음</button></nav>}
    {selected && <WorklogDetail entry={selected} onClose={() => setSelected(null)} />}
  </section>;
}

export function WorklogManager({ students }: { students: Student[] }) {
  const [input, setInput] = useState(blankInput);
  const [editing, setEditing] = useState<WorklogEntry | null>(null);
  const [month, setMonth] = useState(() => koreanDateStr().slice(0, 7));
  const [category, setCategory] = useState('');
  const [search, setSearch] = useState('');
  const [archived, setArchived] = useState(false);
  const [page, setPage] = useState(0);
  const [refresh, setRefresh] = useState(0);
  const [data, setData] = useState<WorklogList | null>(null);
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState('');
  const [failed, setFailed] = useState<UploadJob[]>([]);
  const [selected, setSelected] = useState<WorklogSnapshot | null>(null);
  const cameraRef = useRef<HTMLInputElement>(null);
  const galleryRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const requestRef = useRef<{ key: string; id: string } | null>(null);
  const range = month && /^20\d{2}-(0[1-9]|1[0-2])$/.test(month) ? reportRange('monthly', month) : null;
  const query = new URLSearchParams({ ...(range ? { start: range.start, end: range.end } : {}), category, search, archived: String(archived), page: String(page) }).toString();
  useEffect(() => {
    let active = true;
    api<WorklogList>(`?${query}`).then(result => { if (active) { setData(result); setPage(result.page); setError(''); } }).catch(reason => { if (active) { setError(reason.message); setData(null); } });
    return () => { active = false; };
  }, [query, refresh]);

  function reload() { setData(null); setRefresh(value => value + 1); }
  function saved(date: string) { setMonth(date.slice(0, 7)); setCategory(''); setSearch(''); setArchived(false); setPage(0); reload(); }
  function resetForm() { setEditing(null); requestRef.current = null; setInput(value => ({ ...blankInput(), date: value.date, group: value.group, author: value.author })); }
  async function save(event: React.FormEvent) {
    event.preventDefault(); setBusy('save'); setMessage('');
    const key = JSON.stringify(input);
    if (!requestRef.current || requestRef.current.key !== key) requestRef.current = { key, id: newId() };
    try {
      await api('', { action: editing ? 'update' : 'create', id: editing?.id || requestRef.current.id, revision: editing?.revision, input });
      saved(input.date); setMessage(editing ? '기록을 수정했습니다.' : '누적 업무 기록에 저장했습니다. 다음 기록을 이어서 입력할 수 있습니다.'); resetForm();
    } catch (reason) { setMessage((reason as Error).message); } finally { setBusy(''); }
  }
  async function upload(jobs: UploadJob[]) {
    if (!jobs.length) return;
    setBusy('upload'); setMessage('');
    const failures: UploadJob[] = [];
    let completed = 0;
    for (let index = 0; index < jobs.length; index++) {
      const job = jobs[index];
      const useDetails = jobs.length === 1 && input.category === 'receipt';
      const receiptInput: WorklogInput = job.input || { ...input, date: validWorklogDate(input.date) ? input.date : koreanDateStr(), category: 'receipt', scope: undefined, period: undefined, title: useDetails && input.title.trim() ? input.title : '영수증', content: useDetails ? input.content : '', studentName: '', studentId: undefined, amount: useDetails ? input.amount : null };
      setMessage(`영수증 ${index + 1}/${jobs.length}장 저장 중…`);
      try {
        const image = await prepareReceiptImage(job.file);
        await api('', { action: 'create', id: job.id, input: receiptInput, image, fileName: job.file.name });
        completed++;
      } catch (reason) { failures.push({ ...job, input: receiptInput, error: (reason as Error).message }); }
    }
    setFailed(previous => [...previous.filter(job => !jobs.some(attempt => attempt.id === job.id)), ...failures]); setBusy('');
    if (completed) {
      saved(jobs[0].input?.date || (validWorklogDate(input.date) ? input.date : koreanDateStr()));
      setInput(value => ({ ...value, title: '', content: '', amount: null, studentName: '', studentId: undefined }));
    }
    setMessage(`${completed}장 저장 완료${failures.length ? ` · ${failures.length}장은 다시 올려 주세요.` : '. 사진을 계속 촬영해 추가할 수 있습니다.'}`);
  }
  async function changeArchive(entry: WorklogEntry) {
    setBusy(entry.id); setMessage('');
    try {
      await api('', { action: entry.archived ? 'restore' : 'archive', id: entry.id, revision: entry.revision });
      if (editing?.id === entry.id) resetForm();
      setMessage(entry.archived ? '기록을 복원했습니다.' : '보관함으로 옮겼습니다. 보관한 기록은 새 보고서 집계에서 제외됩니다.'); reload();
    } catch (reason) { setMessage((reason as Error).message); } finally { setBusy(''); }
  }
  const groups = [...new Set(students.map(student => student.classGroup))].filter(Boolean).sort();
  return <div className={styles.manager}>
    <section className={styles.captureBar}><div><Receipt size={24} /><div><h2>영수증은 찍고 바로 저장</h2><p>사진마다 기록 1건씩 자동 저장됩니다. 여러 장을 선택하면 금액과 사용 내용은 저장 후 각각 입력할 수 있습니다.</p></div></div><div className={styles.captureButtons}>
      <button type="button" className={styles.primary} disabled={!!busy || !!editing} onClick={() => cameraRef.current?.click()}><Camera size={18} />영수증 촬영</button>
      <button type="button" disabled={!!busy || !!editing} onClick={() => galleryRef.current?.click()}><ImagePlus size={18} />사진 선택</button>
      <input ref={cameraRef} type="file" accept="image/*" capture="environment" className={styles.hidden} aria-label="영수증 촬영 파일" onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ''; void upload(files.map(file => ({ id: newId(), file }))); }} />
      <input ref={galleryRef} type="file" accept="image/*" multiple className={styles.hidden} aria-label="영수증 사진 선택 파일" onChange={event => { const files = Array.from(event.target.files || []); event.target.value = ''; void upload(files.map(file => ({ id: newId(), file }))); }} />
    </div></section>
    {message && <p role="status" className={styles.message}>{message}</p>}
    {failed.length > 0 && <div role="alert" className={styles.failed}><strong>저장하지 못한 사진 {failed.length}장</strong>{failed.map(job => <p key={job.id}>{job.file.name}: {job.error}</p>)}<button type="button" disabled={!!busy} onClick={() => void upload(failed)}>실패한 사진 다시 올리기</button></div>}
    <form ref={formRef} className={styles.panel} onSubmit={save}>
      <div className={styles.formHeading}><h2><NotebookPen size={19} />{editing ? '기록 수정' : '업무 기록 추가'}</h2>{editing && <button type="button" onClick={resetForm} disabled={!!busy}>수정 취소</button>}</div>
      <fieldset disabled={!!busy} className={styles.formFields}>
      <div className={styles.formGrid}>
        <label>기록 종류<select value={input.category} disabled={!!editing?.attachment} onChange={event => setInput({ ...input, category: event.target.value as WorklogCategory, ...(event.target.value === 'receipt' ? { studentId: undefined, studentName: '', scope: undefined, period: undefined } : {}), ...(event.target.value !== 'student-note' ? { audience: undefined } : {}) })}>{worklogCategories.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        {input.category !== 'receipt' && (input.category === 'student-note' || input.scope) ? <NotePeriodFields value={input} onChange={setInput} /> : <label>기록 날짜<input type="date" required value={input.date} onChange={event => setInput({ ...input, date: event.target.value })} /></label>}
        <label>반<select value={input.group} disabled={!!input.studentId || input.audience === 'all-students'} onChange={event => setInput({ ...input, group: event.target.value })}><option value="">전체 반 / 공통</option>{[...new Set([...groups, input.group])].filter(Boolean).map(group => <option key={group}>{group}</option>)}</select></label>
        <label>작성자<input value={input.author} maxLength={40} placeholder="미입력 시 관리자" onChange={event => setInput({ ...input, author: event.target.value })} /></label>
        <label className={styles.wide}>제목<input required value={input.title} maxLength={100} placeholder={input.category === 'receipt' ? '예: 발표회 간식 구입' : '예: 숙제 습관 상담'} onChange={event => setInput({ ...input, title: event.target.value })} /></label>
        {input.category === 'receipt' ? <label>금액 (원)<input type="number" min={0} max={1_000_000_000} step={1} value={input.amount ?? ''} placeholder="나중에 입력 가능" onChange={event => setInput({ ...input, amount: event.target.value === '' ? null : Number(event.target.value) })} /></label> : <label>학생{input.category !== 'student-note' && ' (선택)'}<select required={input.category === 'student-note'} value={input.audience === 'all-students' ? 'all-students' : input.studentId || (input.studentName ? 'legacy' : '')} onChange={event => { const student = students.find(item => item.id === event.target.value); setInput({ ...input, studentId: student?.id, studentName: student?.name || '', group: student?.classGroup || '', audience: event.target.value === 'all-students' ? 'all-students' : undefined }); }}><option value="">학생 선택</option>{input.category === 'student-note' && <option value="all-students">전체 학생 · 공통</option>}{!input.studentId && input.studentName && <option value="legacy">{input.studentName} · 이전 기록</option>}{input.studentId && !students.some(student => student.id === input.studentId) && <option value={input.studentId}>{input.studentName} · 현재 명단에 없음</option>}{[...students].sort((a, b) => a.name.localeCompare(b.name, 'ko')).map(student => <option key={student.id} value={student.id}>{student.name} · {student.classGroup || '반 미지정'}</option>)}</select></label>}
        <label className={styles.full}>내용<textarea required={input.category === 'student-note'} rows={4} maxLength={2000} value={input.content} placeholder="상담 내용, 조치사항, 사용 내역 등을 적어 주세요." onChange={event => setInput({ ...input, content: event.target.value })} /></label>
      </div><div className={styles.formFooter}><p>날짜별로 쌓인 기록은 주간·월간 보고서에서 자동으로 불러옵니다.</p><button disabled={!!busy} className={styles.primary}>{busy === 'save' ? '저장 중…' : editing ? '수정 저장' : '기록 저장 후 계속 입력'}</button></div>
      </fieldset>
    </form>
    <section className={styles.panel}>
      <div className={styles.listHeading}><div><h2>{archived ? '보관함' : '쌓아 둔 업무 기록'}</h2><p>{data ? `${data.total}건 · 영수증/지출 ${data.receiptCount}건 · 입력 금액 합계 ${data.receiptTotal.toLocaleString('ko-KR')}원` : '기록을 불러오는 중…'}</p></div><button type="button" onClick={reload}>새로고침</button></div>
      <div className={styles.filters}>
        <label>기간<input type="month" value={month} onChange={event => { setMonth(event.target.value); setPage(0); setData(null); }} /></label>
        <button type="button" onClick={() => { setMonth(''); setPage(0); setData(null); }}>전체 기간</button>
        <label>종류<select value={category} onChange={event => { setCategory(event.target.value); setPage(0); setData(null); }}><option value="">전체 종류</option>{worklogCategories.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
        <label className={styles.search}>검색<input value={search} onChange={event => { setSearch(event.target.value); setPage(0); setData(null); }} placeholder="학생 · 제목 · 내용 검색" /></label>
        <label className={styles.check}><input type="checkbox" checked={archived} onChange={event => { setArchived(event.target.checked); setPage(0); setData(null); }} />보관함 보기</label>
      </div>
      {error && <p role="alert" className={styles.failed}>{error}</p>}
      {data?.entries.length === 0 && <p className={styles.empty}>해당 기간에 저장된 기록이 없습니다. 사진이나 업무 기록을 추가해 주세요.</p>}
      <div className={styles.entries}>{data?.entries.map(entry => <article key={entry.id}>
        <button type="button" className={styles.entryMain} onClick={() => setSelected(entry)}><span>{worklogPeriodLabel(entry)} · {categoryLabel(entry.category)} · {entry.audience === 'all-students' ? '전체 학생 · 공통' : entry.group || '전체 반'}</span><strong>{entry.audience === 'all-students' ? '전체 학생 · ' : entry.studentName ? `${entry.studentName} · ` : ''}{entry.title}</strong><p>{entry.content || (entry.attachment ? '영수증 사진이 저장되어 있습니다.' : '기재된 내용이 없습니다.')}</p><small>{entry.category === 'receipt' ? `${entry.amount === null ? '금액 미입력' : `${entry.amount.toLocaleString('ko-KR')}원`} · ` : ''}{entry.attachment ? '사진 보기 · ' : ''}{entry.author}</small></button>
        <div className={styles.entryActions}><button type="button" disabled={!!busy || entry.archived} onClick={() => { setEditing(entry); setInput(entryInput(entry)); setMessage(''); formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }}>수정</button><button type="button" disabled={!!busy} onClick={() => void changeArchive(entry)}>{entry.archived ? '복원' : '보관'}</button></div>
      </article>)}</div>
      {data && data.total > 20 && <nav className={styles.pager} aria-label="업무 기록 페이지"><button disabled={data.page === 0} onClick={() => { setPage(data.page - 1); setData(null); }}>이전</button><span>{data.page + 1} / {Math.ceil(data.total / 20)}</span><button disabled={(data.page + 1) * 20 >= data.total} onClick={() => { setPage(data.page + 1); setData(null); }}>다음</button></nav>}
    </section>
    {selected && <WorklogDetail entry={selected} onClose={() => setSelected(null)} />}
  </div>;
}
