'use client';

import { useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Bell } from 'lucide-react';
import AcademyNoticeDialog from './AcademyNoticeDialog';
import { noticeReadKey, type AcademyNotice } from '@/lib/academy-notices';
import styles from './academy-notice.module.css';

export default function StudentNoticeCenter({ studentId }: { studentId: string }) {
  const pathname = usePathname();
  const [entries, setEntries] = useState<AcademyNotice[]>([]), [read, setRead] = useState<Record<string, boolean>>({});
  const [open, setOpen] = useState(false), [error, setError] = useState(''), [refresh, setRefresh] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [loginRequired, setLoginRequired] = useState(false);
  const home = pathname === `/student/${studentId}`;
  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const response = await fetch('/api/academy-notices?view=student', { cache: 'no-store' });
        const data = await response.json();
        if (active) setLoginRequired(response.status === 401);
        if (!response.ok) throw new Error(data.error || '학원 공지를 불러오지 못했어요.');
        if (!active) return;
        const next = data.entries as AcademyNotice[];
        setEntries(next); setError(''); setLoaded(true);
        setRead(previous => {
          const loaded = { ...previous };
          for (const entry of next) { try { if (localStorage.getItem(noticeReadKey(studentId, entry)) === 'read') loaded[noticeReadKey(studentId, entry)] = true; } catch { /* Reading remains available when browser storage is blocked. */ } }
          return loaded;
        });
      } catch (reason) { if (active) { setError((reason as Error).message); setLoaded(true); setEntries([]); } }
    };
    void load(); const timer = setInterval(() => { void load(); }, 60_000);
    const onFocus = () => { void load(); };
    window.addEventListener('focus', onFocus);
    return () => { active = false; clearInterval(timer); window.removeEventListener('focus', onFocus); };
  }, [studentId, refresh]);
  const unread = entries.filter(entry => !read[noticeReadKey(studentId, entry)]).length;
  useEffect(() => {
    if (!home || !unread || open) return;
    let active = true;
    const attempt = () => { if (active && !document.querySelector('dialog[open]')) setOpen(true); };
    // Wait until an existing weekly achievement or learning dialog has closed.
    const observer = new MutationObserver(attempt);
    observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['open'] });
    queueMicrotask(attempt);
    return () => { active = false; observer.disconnect(); };
  }, [home, unread, open]);
  function close() {
    const keys = entries.map(entry => noticeReadKey(studentId, entry));
    for (const key of keys) { try { localStorage.setItem(key, 'read'); } catch { /* The in-memory read state still works for this visit. */ } }
    setRead(previous => ({ ...previous, ...Object.fromEntries(keys.map(key => [key, true])) })); setOpen(false);
  }
  return <><button type="button" className={styles.trigger} onClick={() => setOpen(true)} aria-haspopup="dialog" aria-expanded={open} aria-label={`학원 공지 보기${loginRequired ? ', 학생 로그인 필요' : unread ? `, 새 공지 ${unread}건` : ''}`}><Bell size={17} aria-hidden="true" />학원 공지{loginRequired ? ' · 로그인' : unread > 0 && <b>{unread}</b>}</button>{open && <AcademyNoticeDialog entries={entries} onClose={close} loading={!loaded} error={error} loginRequired={loginRequired} onRetry={() => { setLoaded(false); setRefresh(value => value + 1); }} />}</>;
}
