'use client';

import { useEffect, useState } from 'react';
import { categoryLabel, worklogPeriodLabel, type WorklogEntry } from '@/lib/director-worklog';
import { koreanDateStr } from '@/lib/utils';
import { WorklogDetail, worklogApi, type WorklogList } from '@/app/admin/reports/director/worklog-panel';
import styles from './dashboard-notes-by-date.module.css';

export default function DashboardNotesByDate({ refreshKey }: { refreshKey: number }) {
  const [date, setDate] = useState(koreanDateStr);
  const [page, setPage] = useState(0);
  const [data, setData] = useState<WorklogList | null>(null);
  const [error, setError] = useState('');
  const [selected, setSelected] = useState<WorklogEntry | null>(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!/^20\d{2}-\d{2}-\d{2}$/.test(date)) return;
    let active = true;
    const query = new URLSearchParams({ category: 'student-note', start: date, end: date, page: String(page) });
    worklogApi<WorklogList>(`?${query}`).then(result => {
      if (!active) return;
      setData(result);
      setPage(result.page);
      setError('');
    }).catch(reason => {
      if (!active) return;
      setData(null);
      setError(reason instanceof Error ? reason.message : '특이사항을 불러오지 못했습니다.');
    });
    return () => { active = false; };
  }, [date, page, refreshKey, reloadKey]);

  const changeDate = (value: string) => { setDate(value); setPage(0); setData(null); setError(''); };
  return <div className={styles.panel}>
    <div className={styles.toolbar}>
      <label htmlFor="dashboard-notes-date">특이사항 조회 날짜</label>
      <input id="dashboard-notes-date" type="date" value={date} onChange={event => changeDate(event.target.value)} />
      <button type="button" onClick={() => changeDate(koreanDateStr())}>오늘</button>
      <button type="button" onClick={() => { setData(null); setError(''); setReloadKey(value => value + 1); }}>새로고침</button>
      {data && <span>{data.total}건</span>}
    </div>
    {error && <p className={styles.error} role="alert">{error}</p>}
    {!data && !error && <p className={styles.empty} role="status">특이사항을 불러오는 중…</p>}
    {data?.total === 0 && <p className={styles.empty}>선택한 날짜에 해당하는 특이사항이 없습니다.</p>}
    {data && data.entries.length > 0 && <ul className={styles.list}>{data.entries.map(entry => <li key={entry.id}>
      <button type="button" onClick={() => setSelected(entry)} aria-label={`${entry.studentName || '전체 학생 공통'} 특이사항 자세히 보기`}>
        <span className={styles.meta}>{worklogPeriodLabel(entry)} · {categoryLabel(entry.category)}</span>
        <strong>{entry.audience === 'all-students' ? '전체 학생 · 공통' : entry.studentName || '학생 미지정'}</strong>
        <span className={styles.content}>{entry.content || entry.title}</span>
      </button>
    </li>)}</ul>}
    {data && data.total > 20 && <nav className={styles.pager} aria-label="특이사항 목록 페이지"><button type="button" disabled={data.page === 0} onClick={() => { setPage(data.page - 1); setData(null); }}>이전</button><span>{data.page + 1} / {Math.ceil(data.total / 20)}</span><button type="button" disabled={(data.page + 1) * 20 >= data.total} onClick={() => { setPage(data.page + 1); setData(null); }}>다음</button></nav>}
    {selected && <WorklogDetail entry={selected} onClose={() => setSelected(null)} />}
  </div>;
}
