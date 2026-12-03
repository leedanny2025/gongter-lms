'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Download, FileCheck2, Inbox, NotebookPen, Send, UserRound } from 'lucide-react';
import { useStore } from '@/lib/store';
import { getPrevWeek, getWeekKey, koreanDateStr } from '@/lib/utils';
import { emptyReportOperations, type DirectorReport, type ReportInput, type ReportSummary, type ReportType } from '@/lib/director-report';
import { reportMonthWeek, reportPeriodLabel, reportWeeksInMonth } from '@/lib/director-report-weeks';
import { ReportDocument } from './report-document';
import { OperationCounts, OperationNotes } from './operation-fields';
import { ReportWorklog, WorklogManager } from './worklog-panel';
import { StudentNotesPanel } from './student-notes-panel';
import styles from './reports.module.css';

const kindLabel = (type: ReportType) => type === 'weekly' ? '주간' : '월간';
const dateTime = (value: string) => new Date(value).toLocaleString('ko-KR', { timeZone: 'Asia/Seoul', hour12: false });
async function api<T>(query = '', body?: unknown): Promise<T> {
  const response = await fetch(`/api/director-reports${query}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data as T;
}

export default function DirectorReportsPage() {
  const { state } = useStore();
  const [tab, setTab] = useState<'write' | 'inbox' | 'worklog' | 'students'>('write');
  const [type, setType] = useState<ReportType>('weekly');
  const [weeklySelection, setWeeklySelection] = useState(() => { const week = getPrevWeek(getWeekKey()); return { week, month: reportMonthWeek(week).month }; });
  const week = weeklySelection.week;
  const weekOptions = /^20\d{2}-(0[1-9]|1[0-2])$/.test(weeklySelection.month) ? reportWeeksInMonth(weeklySelection.month) : [];
  const selectedWeek = weekOptions.find(item => item.week === week);
  const [month, setMonth] = useState(() => { const date = new Date(`${koreanDateStr().slice(0, 7)}-01T12:00:00Z`); date.setUTCMonth(date.getUTCMonth() - 1); return date.toISOString().slice(0, 7); });
  const [group, setGroup] = useState('');
  const [author, setAuthor] = useState('');
  const [summary, setSummary] = useState('');
  const [nextPlan, setNextPlan] = useState('');
  const [operations, setOperations] = useState(emptyReportOperations);
  const [includeWorklog, setIncludeWorklog] = useState(true);
  const [draft, setDraft] = useState<{ report: DirectorReport; proof: string } | null>(null);
  const [selected, setSelected] = useState<DirectorReport | null>(null);
  const [reports, setReports] = useState<ReportSummary[]>([]);
  const [filter, setFilter] = useState<'all' | ReportType>('all');
  const [page, setPage] = useState(0);
  const [busy, setBusy] = useState('');
  const [message, setMessage] = useState('');
  const [loadError, setLoadError] = useState('');
  const printRef = useRef<HTMLDivElement>(null);
  const activeReport = tab === 'write' ? draft?.report : tab === 'inbox' ? selected : null;
  const load = useCallback(async () => {
    try { const data = await api<{ reports: ReportSummary[] }>(); setReports(data.reports); setLoadError(''); }
    catch (error) { setLoadError((error as Error).message); }
  }, []);
  useEffect(() => {
    let cancelled = false;
    api<{ reports: ReportSummary[] }>().then(data => { if (!cancelled) setReports(data.reports); })
      .catch(error => { if (!cancelled) setLoadError(error.message); });
    return () => { cancelled = true; };
  }, []);

  function changeWeeklyMonth(value: string) {
    const options = /^20\d{2}-(0[1-9]|1[0-2])$/.test(value) ? reportWeeksInMonth(value) : [];
    const selected = options[Math.min((selectedWeek?.number || 1) - 1, options.length - 1)];
    setWeeklySelection({ month: value, week: selected?.week || '' });
  }

  async function preview(event: React.FormEvent) {
    event.preventDefault();
    if (type === 'weekly' && !selectedWeek) { setMessage('대상 월과 학습 주차를 선택해 주세요.'); return; }
    setBusy('preview'); setMessage('');
    try {
      const input: ReportInput = { type, period: type === 'weekly' ? week : month, group, author, summary, nextPlan, operations, includeWorklog };
      setDraft(await api('', { action: 'preview', input }));
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(''); }
  }
  async function submit() {
    if (!draft) return;
    setBusy('submit'); setMessage('');
    try {
      const result = await api<{ report: DirectorReport }>('', { action: 'submit', ...draft });
      setSelected(result.report); setDraft(null); setTab('inbox'); setPage(0); setFilter('all');
      setMessage('원장님 제출함에 등록했습니다. 제출 당시 내용으로 PDF를 내려받을 수 있습니다.');
      await load();
    } catch (error) { setMessage((error as Error).message); } finally { setBusy(''); }
  }
  async function openReport(id: string) {
    setBusy('open'); setMessage('');
    try { setSelected((await api<{ report: DirectorReport }>(`?id=${encodeURIComponent(id)}`)).report); }
    catch (error) { setMessage((error as Error).message); } finally { setBusy(''); }
  }
  async function download() {
    if (!activeReport || !printRef.current) return;
    setBusy('pdf'); setMessage('');
    try {
      const [{ default: html2canvas }, { default: JsPDF }] = await Promise.all([import('html2canvas'), import('jspdf')]);
      await document.fonts.ready;
      const pdf = new JsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
      const sheets = Array.from(printRef.current.querySelectorAll<HTMLElement>('[data-report-sheet]'));
      if (sheets.length !== 2) throw new Error('보고서 구성을 확인해 주세요.');
      for (let index = 0; index < sheets.length; index++) {
        const canvas = await html2canvas(sheets[index], { scale: 2, backgroundColor: '#ffffff', useCORS: true });
        if (index) pdf.addPage();
        const width = Math.min(190, 277 * canvas.width / canvas.height);
        pdf.addImage(canvas.toDataURL('image/jpeg', .95), 'JPEG', (210 - width) / 2, 10, width, width * canvas.height / canvas.width);
      }
      pdf.save(`${activeReport.submittedAt ? '원장님제출본' : '미리보기'}_${kindLabel(activeReport.type)}_${reportPeriodLabel(activeReport.type, activeReport.period).replace(/\s/g, '')}.pdf`);
    } catch { setMessage('PDF를 만들지 못했습니다. 다시 시도해 주세요.'); } finally { setBusy(''); }
  }
  const visibleReports = reports.filter(report => filter === 'all' || report.type === filter);
  const currentPage = Math.min(page, Math.max(0, Math.ceil(visibleReports.length / 4) - 1));
  return <div className={styles.page}>
    <header className={styles.pageHeader}><div><h2>원장님 보고</h2><p>업무 보고서와 학생별 학습 현황을 2장으로 정리해 제출하세요.</p></div></header>
    <div className={styles.tabs} role="tablist" aria-label="원장님 보고 메뉴"><button role="tab" aria-selected={tab === 'write'} onClick={() => { setTab('write'); setMessage(''); }} disabled={!!busy}><FileCheck2 size={17} />보고서 작성</button><button role="tab" aria-selected={tab === 'students'} onClick={() => { setTab('students'); setMessage(''); }} disabled={!!busy}><UserRound size={17} />학생별 특이사항</button><button role="tab" aria-selected={tab === 'worklog'} onClick={() => { setTab('worklog'); setMessage(''); }} disabled={!!busy}><NotebookPen size={17} />누적 업무 기록</button><button role="tab" aria-selected={tab === 'inbox'} onClick={() => { setTab('inbox'); setMessage(''); void load(); }} disabled={!!busy}><Inbox size={17} />제출함 <span>{reports.length}</span></button></div>
    {message && <p role="status" className={styles.message}>{message}</p>}
    {tab === 'worklog' && <WorklogManager students={state.students} />}
    {tab === 'students' && <StudentNotesPanel students={state.students} initialWeek={week} />}
    {tab === 'write' && !draft && <form className={styles.panel} onSubmit={preview}>
      <h2>제출할 보고서 준비</h2><div className={`${styles.formGrid} ${type === 'weekly' ? styles.weeklyFormGrid : ''}`}>
        <label className={styles.reportTypeField}>보고 종류<select value={type} onChange={event => setType(event.target.value as ReportType)}><option value="weekly">주간 리포트</option><option value="monthly">월간 리포트</option></select></label>
        {type === 'weekly' ? <>
          <label>대상 월<input required type="month" value={weeklySelection.month} onChange={event => changeWeeklyMonth(event.target.value)} /></label>
          <label>학습 주차<select required value={week} disabled={!weekOptions.length} onChange={event => setWeeklySelection({ ...weeklySelection, week: event.target.value })}>{!weekOptions.length && <option value="">월을 먼저 선택해 주세요</option>}{weekOptions.map(item => <option key={item.week} value={item.week}>{item.label}</option>)}</select>{selectedWeek && <small>{selectedWeek.start} ~ {selectedWeek.end} · 토요일~금요일</small>}</label>
        </> : <label>대상 월<input required type="month" value={month} onChange={event => setMonth(event.target.value)} /></label>}
        <label className={styles.reportDetailsField}>반 선택<select value={group} onChange={event => setGroup(event.target.value)}><option value="">전체 반</option>{[...new Set(state.students.map(student => student.classGroup))].filter(Boolean).sort().map(name => <option key={name}>{name}</option>)}</select></label>
        <label className={styles.reportDetailsField}>작성자<input required maxLength={40} value={author} onChange={event => setAuthor(event.target.value)} placeholder="선생님 이름" autoComplete="name" /></label>
      </div>
      {type === 'weekly' && <p className={styles.weekConvention}>주차는 마무리 금요일이 속한 달의 1~5주차로 표시합니다.</p>}
      <div className={styles.formPageLabel}><span>1장</span><strong>업무 보고서</strong><p>운영 현황과 주요 업무를 적어 주세요.</p></div>
      <div className={styles.includeWorklog}><label><input type="checkbox" checked={includeWorklog} onChange={event => setIncludeWorklog(event.target.checked)} />선택한 기간의 누적 업무 기록 자동 포함</label><button type="button" onClick={() => setTab('worklog')}>영수증 · 상담 기록 추가 →</button><p>기간과 반에 맞는 학생 특이사항·상담·영수증을 모읍니다. PDF에는 항목별 최근 3건과 전체 건수·지출 합계를 표시하고, 전체 내용과 사진은 제출본에서 열 수 있습니다. 학생별 전체 이력은 ‘학생별 특이사항’에서 확인하세요.</p></div>
      <OperationCounts value={operations} onChange={setOperations} />
      <label className={styles.field}>수업 특이사항<textarea maxLength={1200} rows={4} value={summary} onChange={event => setSummary(event.target.value)} placeholder="수업 진행 상황, 학생 변화, 확인이 필요한 내용을 적어 주세요." /></label>
      <label className={styles.field}>다음 계획 · 원장님 요청사항<textarea maxLength={800} rows={3} value={nextPlan} onChange={event => setNextPlan(event.target.value)} placeholder="다음 기간의 학습 계획이나 원장님께 요청할 내용을 적어 주세요." /></label>
      <OperationNotes value={operations} onChange={setOperations} />
      <div className={styles.formPageLabel}><span>2장</span><strong>학생별 학습 현황</strong><p>출석·보충·숙제·시험·퀴즈 기록이 자동으로 정리됩니다.</p></div>
      <div className={styles.formFooter}><p>총 2장으로 내려받을 수 있습니다. 업무 내용은 핵심 위주로 간단히 적어 주세요.</p><button className={styles.primary} disabled={!!busy}>{busy === 'preview' ? '기록 정리 중…' : '미리보기 만들기'}</button></div>
    </form>}
    {tab === 'inbox' && !selected && <section className={styles.panel}>
      <div className={styles.inboxHeading}><div><h2>원장님 제출함</h2><p>관리자 로그인 후 제출본을 열고 PDF로 내려받을 수 있습니다.</p></div><button type="button" className={styles.secondary} onClick={() => void load()}>새로고침</button></div>
      <label className={styles.filter}>보고 종류<select value={filter} onChange={event => { setFilter(event.target.value as typeof filter); setPage(0); }}><option value="all">전체</option><option value="weekly">주간</option><option value="monthly">월간</option></select></label>
      {loadError ? <p role="alert" className={styles.message}>{loadError}</p> : visibleReports.length === 0 ? <p className={styles.empty}>아직 제출된 보고서가 없습니다.</p> : <div className={styles.inboxList}>{visibleReports.slice(currentPage * 4, currentPage * 4 + 4).map(report => <button disabled={!!busy} onClick={() => void openReport(report.id)} key={report.id}><span className={styles.kind}>{kindLabel(report.type)}</span><div><strong>{reportPeriodLabel(report.type, report.period)}</strong><p>{report.start} ~ {report.end}</p><p>{report.group || '전체 반'} · {report.studentCount}명 · {report.author}</p><small>{report.submittedAt && dateTime(report.submittedAt)} 제출</small></div><span className={styles.submitted}>제출 완료</span><span>열기 →</span></button>)}</div>}
      {visibleReports.length > 4 && <nav className={styles.pager} aria-label="제출함 페이지"><button disabled={currentPage === 0} onClick={() => setPage(currentPage - 1)}>이전</button><span>{currentPage + 1} / {Math.ceil(visibleReports.length / 4)}</span><button disabled={(currentPage + 1) * 4 >= visibleReports.length} onClick={() => setPage(currentPage + 1)}>다음</button></nav>}
    </section>}
    {activeReport && <><div className={styles.actionBar}><button disabled={!!busy} className={styles.secondary} onClick={() => tab === 'write' ? setDraft(null) : setSelected(null)}>{tab === 'write' ? '← 내용 수정' : '← 제출함 목록'}</button><p>{activeReport.submittedAt ? '제출 당시 내용이 보관된 보고서입니다.' : '아래 내용을 확인한 뒤 제출해 주세요.'}</p><button disabled={!!busy} className={styles.secondary} onClick={() => void download()}><Download size={16} />{busy === 'pdf' ? 'PDF 생성 중…' : 'PDF 다운로드'}</button>{tab === 'write' && <button disabled={!!busy} className={styles.primary} onClick={() => void submit()}><Send size={16} />{busy === 'submit' ? '제출 중…' : '원장님께 제출'}</button>}</div><p className={styles.documentGuide}>1장 업무 보고서 · 2장 학생별 학습 현황 · PDF 총 2장</p><div className={styles.documentStack}><ReportDocument report={activeReport} /></div><ReportWorklog key={activeReport.id} entries={activeReport.worklog || []} /><div ref={printRef} aria-hidden="true" className={styles.printArea}><ReportDocument report={activeReport} /></div></>}
  </div>;
}
