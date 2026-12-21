'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, FileText, Plus } from 'lucide-react';
import NoticeEditor, { noticeApi } from '@/components/admin/NoticeEditor';
import AcademyNoticeDialog from '@/components/AcademyNoticeDialog';
import { noticeCalendarDays, noticeKindLabel, noticeOverlaps, noticePeriodLabel, noticeStateLabel, validNoticeMonth, type AcademyNotice, type NoticeKind } from '@/lib/academy-notices';
import { koreanDateStr } from '@/lib/utils';
import styles from '@/components/admin/notices.module.css';

const days = ['일', '월', '화', '수', '목', '금', '토'];
const dateLabel = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long' });

export default function AcademyNoticesPage() {
  const [date, setDate] = useState(koreanDateStr), [month, setMonth] = useState(() => koreanDateStr().slice(0, 7));
  const [archived, setArchived] = useState(false), [refresh, setRefresh] = useState(0), [message, setMessage] = useState(''), [busy, setBusy] = useState('');
  const [result, setResult] = useState<{ key: string; entries: AcademyNotice[]; error: string } | null>(null);
  const [editor, setEditor] = useState<{ kind: NoticeKind; entry?: AcademyNotice } | null>(null), [preview, setPreview] = useState<AcademyNotice | null>(null);
  const query = `?${new URLSearchParams({ month, archived: String(archived) })}`;
  useEffect(() => {
    let active = true;
    noticeApi<{ entries: AcademyNotice[] }>(query).then(data => { if (active) setResult({ key: query, entries: data.entries, error: '' }); })
      .catch(error => { if (active) setResult({ key: query, entries: [], error: error.message }); });
    return () => { active = false; };
  }, [query, refresh]);
  const entries = result?.key === query ? result.entries : [], error = result?.key === query ? result.error : '';
  const loading = result?.key !== query;
  const selected = entries.filter(entry => noticeOverlaps(entry, date, date));
  const today = koreanDateStr();
  function chooseDate(value: string) { setDate(value); setMonth(value.slice(0, 7)); }
  function changeMonth(value: string) { if (validNoticeMonth(value)) { setMonth(value); setDate(`${value}-01`); } }
  function stepMonth(delta: number) { const next = new Date(`${month}-01T12:00:00Z`); next.setUTCMonth(next.getUTCMonth() + delta); changeMonth(next.toISOString().slice(0, 7)); }
  function saved(entry: AcademyNotice) {
    setEditor(null); setArchived(false); setRefresh(value => value + 1);
    const target = noticeOverlaps(entry, date, date) ? date : entry.kind === 'weekly' ? entry.endDate : entry.startDate;
    chooseDate(target); setMessage(entry.published ? '게시했습니다. 적용 기간에 맞춰 학생 공지 팝업에 표시됩니다.' : '임시저장했습니다. 학생에게는 아직 표시되지 않습니다.');
  }
  async function archive(entry: AcademyNotice) {
    setBusy(entry.id); setMessage('');
    try { await noticeApi('', { action: entry.archived ? 'restore' : 'archive', id: entry.id, revision: entry.revision }); setRefresh(value => value + 1); setMessage(entry.archived ? '공지를 복원했습니다.' : '게시를 내렸습니다. 내린 공지 보기에서 다시 복원할 수 있습니다.'); }
    catch (reason) { setMessage((reason as Error).message); } finally { setBusy(''); }
  }
  return <div className={styles.page}>
    <header className={styles.pageHeader}><div><span className={styles.eyebrow}>공터 영어 · 날짜별 안내</span><h1>일정·공지</h1><p>학원 일정과 일간·주간 공지를 한곳에서 관리하세요.</p></div><Link href="/admin/weekly-notice"><FileText size={16} />학습 현황 공지표 →</Link></header>
    {message && <p role="status" className={styles.message}>{message}</p>}
    <div className={styles.toolbar}><div className={styles.monthControls}><button type="button" aria-label="이전 달" onClick={() => stepMonth(-1)} disabled={month === '2000-01'}><ChevronLeft size={20} /></button><input type="month" min="2000-01" max="2099-12" aria-label="일정 조회 월" value={month} onChange={event => changeMonth(event.target.value)} /><button type="button" aria-label="다음 달" onClick={() => stepMonth(1)} disabled={month === '2099-12'}><ChevronRight size={20} /></button><button type="button" onClick={() => chooseDate(today)}>오늘</button></div><button type="button" className={styles.primary} onClick={() => setEditor({ kind: 'schedule' })}><Plus size={17} />일정·공지 등록</button></div>
    <div className={styles.workspace}>
      <section className={styles.calendar} aria-label={`${month} 학원 일정 달력`}>
        <div className={styles.legend}><span><i className={styles.scheduleDot} />학원 일정</span><span><i className={styles.dailyDot} />일간 공지</span><span><i className={styles.weeklyDot} />주간 공지</span></div>
        <div className={styles.weekdays}>{days.map((day, index) => <span key={day} className={index === 0 ? styles.sunday : index === 6 ? styles.saturday : ''}>{day}</span>)}</div>
        <div className={styles.calendarGrid}>{noticeCalendarDays(month).map(day => {
          const items = entries.filter(entry => noticeOverlaps(entry, day, day));
          return <button type="button" key={day} aria-pressed={day === date} aria-label={`${day} ${dateLabel(day)}, ${items.length}건`} onClick={() => chooseDate(day)} className={`${styles.calendarDay} ${day.slice(0, 7) !== month ? styles.otherMonth : ''} ${day === today ? styles.today : ''}`}><strong>{Number(day.slice(8))}</strong><div className={styles.dayEvents}>{items.slice(0, 2).map(entry => <span key={entry.id} className={styles[`${entry.kind}Event`]}>{!entry.published && '· '}{entry.title}</span>)}{items.length > 2 && <small>+{items.length - 2}건</small>}</div><div className={styles.dayDots} aria-hidden="true">{items.slice(0, 3).map(entry => <i key={entry.id} className={styles[`${entry.kind}Dot`]} />)}{items.length > 3 && <small>+{items.length - 3}</small>}</div></button>;
        })}</div>
      </section>
      <section className={styles.agenda}>
        <div className={styles.agendaHeading}><div><span>선택한 날짜</span><h2>{dateLabel(date)}</h2></div><CalendarDays size={23} /></div>
        <div className={styles.quickAdd}>{(['schedule', 'daily', 'weekly'] as NoticeKind[]).map(kind => <button type="button" key={kind} onClick={() => setEditor({ kind })}>+ {noticeKindLabel[kind]}</button>)}</div>
        <label className={styles.archiveToggle}><input type="checkbox" checked={archived} onChange={event => setArchived(event.target.checked)} />내린 공지 보기</label>
        {loading && <p role="status" className={styles.empty}>일정과 공지를 불러오는 중…</p>}
        {error && <div role="alert" className={styles.error}><p>{error}</p><button type="button" onClick={() => setRefresh(value => value + 1)}>다시 불러오기</button></div>}
        {!loading && !error && !selected.length && <div className={styles.empty}><CalendarDays size={31} /><strong>{archived ? '내린 공지가 없습니다.' : '등록된 일정·공지가 없어요.'}</strong><p>날짜를 누르고 일정이나 공지를 등록해 주세요.</p></div>}
        <div className={styles.agendaList}>{selected.map(entry => <article key={entry.id} className={styles.agendaCard}><div className={styles.cardMeta}><span className={styles[`${entry.kind}Event`]}>{noticeKindLabel[entry.kind]}</span><span>{noticeStateLabel(entry, today)}</span></div><h3>{entry.title}</h3><p className={styles.period}>{noticePeriodLabel(entry)}</p>{entry.content && <p className={styles.cardContent}>{entry.content}</p>}{entry.images.length > 0 && <small>사진 {entry.images.length}장 첨부</small>}<div className={styles.cardActions}><button type="button" onClick={() => setPreview(entry)}>미리보기</button>{!entry.archived && <button type="button" disabled={!!busy} onClick={() => setEditor({ kind: entry.kind, entry })}>수정</button>}<button type="button" disabled={!!busy} onClick={() => void archive(entry)}>{entry.archived ? '복원' : '게시 내리기'}</button></div></article>)}</div>
      </section>
    </div>
    <p className={styles.pageHint}>학생에게는 오늘·이번 주 공지와 7일 이내의 학원 일정이 표시됩니다. 임시저장과 내린 공지는 관리자만 볼 수 있습니다.</p>
    {editor && <NoticeEditor key={editor.entry?.id || `${editor.kind}-${date}`} kind={editor.kind} date={date} entry={editor.entry} onClose={() => setEditor(null)} onSaved={saved} />}
    {preview && <AcademyNoticeDialog entries={[preview]} preview onClose={() => setPreview(null)} />}
  </div>;
}
