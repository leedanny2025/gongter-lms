'use client';

import Image from 'next/image';
import { useEffect, useId, useRef, useState } from 'react';
import { Camera, ImagePlus, X } from 'lucide-react';
import MonthWeekPicker from '@/components/MonthWeekPicker';
import { noticeImageUrl } from '@/components/AcademyNoticeDialog';
import { getLearningWeekRange, getWeekKey } from '@/lib/utils';
import { parseAcademyNotice, type AcademyNotice, type AcademyNoticeInput, type NoticeKind } from '@/lib/academy-notices';
import { prepareNoticePhoto } from '@/lib/notice-photo';
import styles from './notices.module.css';

export async function noticeApi<T>(query = '', body?: unknown): Promise<T> {
  const response = await fetch(`/api/academy-notices${query}`, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { cache: 'no-store' });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || '요청을 처리하지 못했습니다.');
  return data as T;
}
function blank(kind: NoticeKind, date: string): AcademyNoticeInput {
  const week = getWeekKey(new Date(`${date}T12:00:00+09:00`)), range = getLearningWeekRange(week);
  return { kind, title: '', content: '', startDate: kind === 'weekly' ? range.start : date, endDate: kind === 'weekly' ? range.end : date, week: kind === 'weekly' ? week : '', startTime: '', endTime: '', published: false };
}
export default function NoticeEditor({ entry, kind, date, onClose, onSaved }: { entry?: AcademyNotice; kind: NoticeKind; date: string; onClose: () => void; onSaved: (entry: AcademyNotice) => void }) {
  const [input, setInput] = useState<AcademyNoticeInput>(() => entry ? { ...entry } : blank(kind, date));
  const [keep, setKeep] = useState(entry?.images || []), [photos, setPhotos] = useState<{ data: string; fileName: string }[]>([]);
  const [busy, setBusy] = useState(false), [processing, setProcessing] = useState(false), [error, setError] = useState('');
  const dialogRef = useRef<HTMLDialogElement>(null), uploadRef = useRef<HTMLInputElement>(null), cameraRef = useRef<HTMLInputElement>(null), errorRef = useRef<HTMLParagraphElement>(null);
  const requestRef = useRef<{ key: string; id: string } | null>(null), headingId = useId();
  const disabled = busy || processing;
  useEffect(() => {
    const dialog = dialogRef.current, previous = document.activeElement as HTMLElement | null, overflow = document.body.style.overflow;
    dialog?.showModal(); document.body.style.overflow = 'hidden';
    return () => { dialog?.close(); document.body.style.overflow = overflow; if (previous?.isConnected) previous.focus({ preventScroll: true }); };
  }, []);
  function fail(message: string) { setError(message); requestAnimationFrame(() => errorRef.current?.focus()); }
  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    if (files.length + keep.length + photos.length > 3) { fail('사진은 최대 3장까지 올릴 수 있습니다.'); return; }
    setProcessing(true); setError('');
    const next: typeof photos = [];
    try { for (const file of Array.from(files)) next.push({ data: await prepareNoticePhoto(file), fileName: file.name }); }
    catch (reason) { fail((reason as Error).message); }
    finally { setPhotos(previous => [...previous, ...next]); setProcessing(false); if (uploadRef.current) uploadRef.current.value = ''; if (cameraRef.current) cameraRef.current.value = ''; }
  }
  async function save(published: boolean) {
    if (disabled) return;
    const body = { input: { ...input, published }, keepImages: keep.map(image => image.digest), newImages: photos };
    try { parseAcademyNotice(body.input, keep.length + photos.length); } catch (reason) { fail((reason as Error).message); return; }
    const key = JSON.stringify(body);
    if (!requestRef.current || requestRef.current.key !== key) requestRef.current = { key, id: `n-${crypto.randomUUID()}` };
    setBusy(true); setError('');
    try { const result = await noticeApi<{ entry: AcademyNotice }>('', { action: 'save', id: entry?.id || requestRef.current.id, revision: entry?.revision || null, ...body }); onSaved(result.entry); }
    catch (reason) { fail((reason as Error).message); } finally { setBusy(false); }
  }
  return <dialog ref={dialogRef} className={styles.editor} aria-labelledby={headingId} onCancel={event => { event.preventDefault(); if (!disabled) onClose(); }}>
    <header className={styles.editorHeader}><div><h2 id={headingId}>{entry ? '일정·공지 수정' : '일정·공지 등록'}</h2><p>날짜를 정하고 글이나 사진으로 안내해 주세요.</p></div><button type="button" disabled={disabled} onClick={onClose} aria-label="공지 작성 닫기"><X size={20} /></button></header>
    <form noValidate onSubmit={event => { event.preventDefault(); void save(true); }}>
      <fieldset disabled={disabled} className={styles.editorFields}>
        <div className={styles.kindChoices} role="group" aria-label="등록 종류">{(['schedule', 'daily', 'weekly'] as NoticeKind[]).map(value => <button key={value} type="button" aria-pressed={input.kind === value} onClick={() => setInput(previous => ({ ...blank(value, date), title: previous.title, content: previous.content, published: previous.published }))}>{value === 'schedule' ? '학원 일정' : value === 'daily' ? '일간 공지' : '주간 공지'}</button>)}</div>
        {input.kind === 'weekly' ? <div><MonthWeekPicker required value={input.week} label="공지 주차" monthLabel="공지 월" onChange={week => { const range = week ? getLearningWeekRange(week) : { start: '', end: '' }; setInput({ ...input, week, startDate: range.start, endDate: range.end }); }} /><p className={styles.hint}>{input.startDate} ~ {input.endDate} · 토요일~금요일</p></div> : <div className={styles.twoFields}><label>{input.kind === 'daily' ? '공지 날짜' : '시작 날짜'}<input required type="date" value={input.startDate} onChange={event => setInput({ ...input, startDate: event.target.value, endDate: input.kind === 'daily' || input.endDate < event.target.value ? event.target.value : input.endDate })} /></label>{input.kind === 'schedule' && <label>종료 날짜<input required type="date" min={input.startDate} value={input.endDate} onChange={event => setInput({ ...input, endDate: event.target.value })} /></label>}</div>}
        {input.kind === 'schedule' && <details className={styles.timeOptions}><summary>시간 지정 {input.startTime ? `· ${input.startTime}${input.endTime ? ` ~ ${input.endTime}` : ''}` : '(선택)'}</summary><div className={styles.twoFields}><label>시작 시간<input type="time" value={input.startTime} onChange={event => setInput({ ...input, startTime: event.target.value })} /></label><label>종료 시간<input type="time" value={input.endTime} onChange={event => setInput({ ...input, endTime: event.target.value })} /></label></div></details>}
        <label>제목<input required maxLength={100} value={input.title} placeholder="예: 이번 주 준비물 안내" onChange={event => setInput({ ...input, title: event.target.value })} /></label>
        <label>안내 내용<textarea rows={4} maxLength={4000} value={input.content} placeholder="학생들이 이해하기 쉽게 적어 주세요. 안내 사진만 첨부해도 됩니다." onChange={event => setInput({ ...input, content: event.target.value })} /></label>
        <section className={styles.photoSection} aria-label="공지 사진 첨부"><div className={styles.photoHeading}><strong>안내 사진 <span>{keep.length + photos.length}/3</span></strong><div><button type="button" onClick={() => cameraRef.current?.click()} disabled={keep.length + photos.length >= 3}><Camera size={16} />사진 촬영</button><button type="button" onClick={() => uploadRef.current?.click()} disabled={keep.length + photos.length >= 3}><ImagePlus size={16} />사진 선택</button></div></div><p className={styles.hint}>사진은 최대 3장까지 올릴 수 있어요. 크기는 자동으로 줄여 저장합니다.</p><input ref={cameraRef} className={styles.hidden} type="file" accept="image/*" capture="environment" onChange={event => void addPhotos(event.target.files)} /><input ref={uploadRef} className={styles.hidden} type="file" accept="image/*" multiple onChange={event => void addPhotos(event.target.files)} />
          {processing && <p role="status" className={styles.hint}>사진을 준비하고 있습니다…</p>}
          <div className={styles.photos}>{keep.map(photo => <div key={photo.digest}><Image unoptimized src={noticeImageUrl(entry!.id, photo.digest)} alt={photo.fileName} width={400} height={400} /><button type="button" aria-label={`${photo.fileName} 첨부 제거`} onClick={() => setKeep(previous => previous.filter(image => image.digest !== photo.digest))}><X size={14} /></button></div>)}{photos.map((photo, index) => <div key={`${index}-${photo.fileName}`}><Image unoptimized src={photo.data} alt={photo.fileName} width={400} height={400} /><button type="button" aria-label={`${photo.fileName} 첨부 제거`} onClick={() => setPhotos(previous => previous.filter((_, item) => item !== index))}><X size={14} /></button></div>)}</div>
        </section>
        <p className={styles.hint}>일간·주간 공지는 해당 기간에, 학원 일정은 7일 전부터 학생 팝업에 표시됩니다.</p>
        {error && <p ref={errorRef} tabIndex={-1} role="alert" className={styles.error}>{error}</p>}
      </fieldset>
      <footer className={styles.editorFooter}><button type="button" disabled={disabled} onClick={() => void save(false)}>임시저장</button><button className={styles.primary} disabled={disabled}>{busy ? '저장 중…' : entry?.published ? '수정 게시' : '학생에게 게시'}</button></footer>
    </form>
  </dialog>;
}
