'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { useStore } from '@/lib/store';
import MakeupHourPlanner from './MakeupHourPlanner';
import styles from './makeup-hour-planner.module.css';

export default function MakeupPlanDialog({ studentId, start, end, initialDate, direct, monthly = false, children, onClose }: { studentId: string; start: string; end: string; initialDate?: string; direct?: boolean; monthly?: boolean; children?: ReactNode; onClose: () => void }) {
  const { state } = useStore();
  const student = state.students.find(item => item.id === studentId);
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    dialog?.showModal(); document.body.style.overflow = 'hidden';
    return () => { dialog?.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  return <dialog ref={ref} className={styles.dialog} aria-labelledby={titleId} onCancel={event => { event.preventDefault(); onClose(); }}>
    <header><div><h2 id={titleId}>{student?.name || '학생'} · 보충 등록</h2><p>{start} ~ {end} · 시간 또는 분으로 입력할 수 있습니다.</p></div><button type="button" aria-label="보충 계획 닫기" onClick={onClose}>×</button></header>
    {children}
    <MakeupHourPlanner key={`${studentId}-${start}-${end}`} studentId={studentId} start={start} end={end} initialDate={initialDate} direct={direct} monthly={monthly} actor="admin" />
  </dialog>;
}
