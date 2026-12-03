'use client';

import Image from 'next/image';
import Link from 'next/link';
import { useEffect, useId, useRef } from 'react';
import { CalendarDays, Megaphone, X } from 'lucide-react';
import { noticeKindLabel, noticePeriodLabel, type AcademyNotice } from '@/lib/academy-notices';
import styles from './academy-notice.module.css';

export const noticeImageUrl = (id: string, digest: string) => `/api/academy-notices/image?id=${encodeURIComponent(id)}&image=${encodeURIComponent(digest)}`;

export default function AcademyNoticeDialog({ entries, onClose, preview = false, error = '', loading = false, loginRequired = false, onRetry }: { entries: AcademyNotice[]; onClose: () => void; preview?: boolean; error?: string; loading?: boolean; loginRequired?: boolean; onRetry?: () => void }) {
  const ref = useRef<HTMLDialogElement>(null), headingRef = useRef<HTMLHeadingElement>(null), headingId = useId();
  useEffect(() => {
    const modal = ref.current, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    modal?.showModal(); document.body.style.overflow = 'hidden'; headingRef.current?.focus({ preventScroll: true });
    return () => { modal?.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={headingId} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header className={styles.dialogHeader}><div><span className={styles.eyebrow}>공터 영어 · 학원 소식</span><h2 id={headingId} ref={headingRef} tabIndex={-1}><Megaphone size={23} aria-hidden="true" />{preview ? '학생 공지 미리보기' : '꼭 확인해 주세요!'}</h2><p>{preview ? '학생에게는 게시 기간에 맞춰 표시됩니다.' : '오늘·이번 주 공지와 7일 이내의 학원 일정이에요.'}</p></div><button type="button" onClick={onClose} aria-label="학원 공지 닫기"><X size={20} /></button></header>
    <div className={styles.noticeBody}>
      {error && <div className={styles.error} role="alert"><p>{error}</p>{loginRequired ? <Link href="/student">학생 로그인으로 이동 →</Link> : onRetry && <button type="button" onClick={onRetry}>다시 불러오기</button>}</div>}
      {loading && <p role="status" className={styles.period}>학원 공지를 불러오는 중…</p>}
      {!entries.length && !error && !loading && <div className={styles.empty}><CalendarDays size={34} /><strong>지금 확인할 공지가 없어요.</strong><p>새로운 소식이 올라오면 여기에서 알려드릴게요.</p></div>}
      {entries.map(entry => <article key={entry.id} className={styles.noticeCard}>
        <span className={`${styles.kind} ${styles[entry.kind]}`}>{noticeKindLabel[entry.kind]}</span><h3>{entry.title}</h3><p className={styles.period}>{noticePeriodLabel(entry)}</p>
        {entry.content && <p className={styles.content}>{entry.content}</p>}
        {entry.images.map((photo, index) => <a key={photo.digest} className={styles.photo} href={noticeImageUrl(entry.id, photo.digest)} target="_blank" rel="noreferrer" aria-label={`${entry.title} 사진 ${index + 1} 크게 보기`}><Image unoptimized src={noticeImageUrl(entry.id, photo.digest)} alt={`${entry.title} 안내 사진 ${index + 1}`} width={1200} height={1600} style={{ width: '100%', height: 'auto' }} /><span>사진을 누르면 크게 볼 수 있어요 ↗</span></a>)}
      </article>)}
    </div>
    <footer className={styles.dialogFooter}><button type="button" onClick={onClose}>{preview ? '미리보기 닫기' : '확인했어요'}</button>{!preview && <small>위쪽 ‘학원 공지’ 버튼으로 다시 볼 수 있어요.</small>}</footer>
  </dialog>;
}
