'use client';

import { useId, useRef, useState } from 'react';
import { useStore } from '@/lib/store';
import { addHoursToTime, allocateMakeupHours, formatMakeupDuration, makeupDurationMinutes, makeupHourLabel, makeupHourSlots, makeupHoursSummary, makeupRequestDescription, makeupSlotAvailableMinutes } from '@/lib/makeup-hours';
import { getLearningWeekRange, getWeekKey, koreanDateStr } from '@/lib/utils';
import { makeupScheduleForDate } from '@/lib/makeup-schedule';
import type { MakeupRequest } from '@/lib/types';
import styles from './makeup-hour-planner.module.css';

type Props = { studentId: string; start: string; end: string; actor: 'admin' | 'student'; initialDate?: string; direct?: boolean; monthly?: boolean };

export default function MakeupHourPlanner({ studentId, start, end, actor, initialDate = '', direct = false, monthly = false }: Props) {
  const { state, saveMakeup } = useStore();
  const student = state.students.find(item => item.id === studentId);
  const slots = student ? makeupHourSlots(student, state.attendanceRecords, state.makeupRequests, start, end, koreanDateStr()) : [];
  const [selectedKey, setSelectedKey] = useState<string | null>(direct ? 'manual' : null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const editing = state.makeupRequests.find(request => request.id === editingId);
  const [method, setMethod] = useState<'lesson' | 'assignment'>('lesson');
  const [duration, setDuration] = useState('1');
  const [unit, setUnit] = useState<'hours' | 'minutes'>('hours');
  const [makeupDate, setMakeupDate] = useState(initialDate || koreanDateStr());
  const [makeupTime, setMakeupTime] = useState(() => makeupScheduleForDate(student, initialDate || koreanDateStr())?.end || '');
  const [customTime, setCustomTime] = useState(false);
  const [assignmentText, setAssignmentText] = useState('');
  const [assignmentDueDate, setAssignmentDueDate] = useState('');
  const [reason, setReason] = useState('');
  const [error, setError] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [recentIds, setRecentIds] = useState<string[]>([]);
  const [waiveOpen, setWaiveOpen] = useState(false);
  const [waiveReason, setWaiveReason] = useState('');
  const formRef = useRef<HTMLFormElement>(null);
  const errorRef = useRef<HTMLParagraphElement>(null);
  const timeLabelId = useId();
  const requestId = useRef<string | null>(null);
  const editingDates = (editing?.hourAllocations?.map(item => item.hourKey.slice(0, 10)) || (editing?.hourKey ? [editing.hourKey.slice(0, 10)] : [])).sort();
  const planningSlots = student && editingDates.length ? makeupHourSlots(student, state.attendanceRecords, state.makeupRequests, [start, editingDates[0]].sort()[0], [end, editingDates.at(-1)!].sort().at(-1)!, koreanDateStr()) : slots;
  const selected = planningSlots.find(slot => slot.key === selectedKey);
  const minutes = Number(duration) * (unit === 'hours' ? 60 : 1);
  const availableMinutes = planningSlots.filter(slot => !selectedKey || selectedKey === 'manual' || slot.key >= selectedKey).reduce((sum, slot) => sum + makeupSlotAvailableMinutes(slot, editingId || undefined), 0);
  const manual = selectedKey === 'manual';
  const defaultSchedule = makeupScheduleForDate(student, makeupDate);
  const endTime = minutes > 0 ? addHoursToTime(makeupTime, minutes / 60) : null;
  const visibleRequests = state.makeupRequests.filter(request => {
    if (request.studentId !== studentId) return false;
    const weekRange = /^20\d{2}-W\d{2}$/.test(request.week) ? getLearningWeekRange(request.week) : null;
    return recentIds.includes(request.id) || slots.some(slot => slot.reservations?.some(item => item.request.id === request.id)) ||
      request.hourAllocations?.some(item => item.hourKey.slice(0, 10) >= start && item.hourKey.slice(0, 10) <= end) ||
      (request.hourKey && request.hourKey.slice(0, 10) >= start && request.hourKey.slice(0, 10) <= end) ||
      (request.makeupDate >= start && request.makeupDate <= end) ||
      (!request.hourKey && weekRange && weekRange.start <= end && weekRange.end >= start);
  }).sort((a, b) => (b.requestedAt || '').localeCompare(a.requestedAt || ''));

  function select(key: string, request?: MakeupRequest) {
    if (busy || request?.settlement || (request && actor === 'student' && request.status !== 'pending')) return;
    setWaiveOpen(false);
    setSelectedKey(key); setEditingId(request?.id || null); requestId.current = request?.id || `mk-${crypto.randomUUID()}`;
    setMethod(request?.makeupMethod || 'lesson');
    const capacity = key === 'manual' ? 60 : slots.filter(slot => slot.key >= key).reduce((sum, slot) => sum + makeupSlotAvailableMinutes(slot), 0);
    const savedMinutes = request ? makeupDurationMinutes(request) : Math.min(60, capacity);
    setUnit(savedMinutes % 60 === 0 ? 'hours' : 'minutes'); setDuration(String(savedMinutes % 60 === 0 ? savedMinutes / 60 : savedMinutes));
    const date = request?.makeupDate || initialDate || koreanDateStr();
    setMakeupDate(date); setMakeupTime(request?.makeupTime?.replace(/^(\d):/, '0$1:') || makeupScheduleForDate(student, date)?.end || '');
    setCustomTime(!!request?.makeupTime);
    setAssignmentText(request?.assignmentText || ''); setAssignmentDueDate(request?.assignmentDueDate || ''); setReason(request?.reason || '');
    setError(''); setMessage('');
    requestAnimationFrame(() => formRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }));
  }
  function changeDate(date: string) {
    setMakeupDate(date);
    if (!customTime) setMakeupTime(makeupScheduleForDate(student, date)?.end || '');
    setError('');
  }
  function showError(message: string) {
    setError(message);
    requestAnimationFrame(() => errorRef.current?.focus());
  }
  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (busy || !student || !selectedKey) return;
    const rounded = Math.round(minutes);
    if (!duration.trim() || !Number.isFinite(minutes) || !Number.isSafeInteger(rounded) || rounded < 1 || Math.abs(minutes - rounded) > 0.000001) { showError('보충 시간은 1분 단위로 입력해 주세요. 예: 0.5시간 또는 30분'); return; }
    let allocations: MakeupRequest['hourAllocations'];
    if (manual && actor === 'student') { showError('결석한 학습 주차를 선택한 뒤 해당 보충 시간을 눌러 수정해 주세요.'); return; }
    try { if (!manual) allocations = allocateMakeupHours(planningSlots, rounded, selectedKey, editingId || undefined); } catch (reason) { showError((reason as Error).message); return; }
    if (method === 'lesson') {
      if (!makeupDate || !/^20\d{2}-\d{2}-\d{2}$/.test(makeupDate) || !makeupTime || (actor === 'student' && makeupDate < koreanDateStr())) { showError(actor === 'admin' ? '보충 날짜와 시작 시·분을 선택해 주세요.' : '오늘 이후의 보충 날짜와 시작 시·분을 선택해 주세요.'); return; }
      if (!addHoursToTime(makeupTime, rounded / 60)) { showError('당일 자정까지 끝나는 시간을 선택해 주세요.'); return; }
    } else {
      if (!assignmentText.trim()) { showError('대체할 과제 내용을 입력해 주세요.'); return; }
      if (actor === 'student' && assignmentDueDate && assignmentDueDate < koreanDateStr()) { showError('과제 제출 예정일을 오늘 이후로 선택해 주세요.'); return; }
    }
    const requestedAt = new Date().toISOString();
    requestId.current ||= `mk-${crypto.randomUUID()}`;
    const request: MakeupRequest = {
      ...editing, id: editing?.id || requestId.current, studentId: student.id, studentName: student.name,
      week: editing?.week || getWeekKey(new Date(`${selected?.date || makeupDate || start}T12:00:00+09:00`)), requestedAt: editing?.requestedAt || requestedAt,
      hourKey: allocations?.[0]?.hourKey, hourAllocations: allocations, durationHours: rounded / 60,
      makeupMethod: method, createdBy: editing?.createdBy || actor, makeupDate: method === 'lesson' ? makeupDate : '', makeupTime: method === 'lesson' ? makeupTime : '',
      assignmentText: method === 'assignment' ? assignmentText.trim() : undefined, assignmentDueDate: method === 'assignment' ? assignmentDueDate || undefined : undefined,
      reason: reason.trim() || undefined, status: actor === 'admin' ? 'approved' : 'pending', approvedAt: actor === 'admin' ? requestedAt : undefined,
      completedHours: Math.min(rounded / 60, editing?.completedHours || 0), completionStatus: editing?.completionStatus,
    };
    setBusy(true); setError('');
    try { await saveMakeup(request); setRecentIds(ids => [...new Set([...ids, request.id])]); setMessage(`${makeupRequestDescription(request)} · ${editing ? '수정' : actor === 'admin' ? '등록' : '신청'} 완료`); setSelectedKey(null); setEditingId(null); requestId.current = null; }
    catch (reason) { showError((reason as Error).message); }
    finally { setBusy(false); }
  }
  async function remove(request: MakeupRequest) {
    if (busy) return;
    setBusy(true); setError('');
    try { await saveMakeup({ ...request, completionStatus: 'cancelled', completedHours: 0, remainingHours: 0 }); setSelectedKey(null); setEditingId(null); setMessage('보충 등록을 취소했습니다. 해당 시간은 다시 등록할 수 있습니다.'); }
    catch (reason) { setError((reason as Error).message); } finally { setBusy(false); }
  }
  const days = [...new Set(slots.map(slot => slot.date))];
  const summary = makeupHoursSummary(slots);
  const freeMinutes = slots.reduce((sum, slot) => sum + makeupSlotAvailableMinutes(slot), 0);
  function assignMonth() {
    const first = slots.find(slot => makeupSlotAvailableMinutes(slot) > 0);
    if (!first) return;
    select(first.key);
    setMethod('assignment');
    setUnit(freeMinutes % 60 === 0 ? 'hours' : 'minutes');
    setDuration(String(freeMinutes % 60 === 0 ? freeMinutes / 60 : freeMinutes));
  }
  async function waiveMonth() {
    if (!student || busy || freeMinutes < 1) return;
    let allocations: MakeupRequest['hourAllocations'];
    try { allocations = allocateMakeupHours(slots, freeMinutes, slots[0].key); }
    catch (reason) { showError((reason as Error).message); return; }
    const now = new Date().toISOString();
    const request: MakeupRequest = {
      id: `mk-${crypto.randomUUID()}`, studentId: student.id, studentName: student.name,
      week: getWeekKey(new Date(`${start}T12:00:00+09:00`)), requestedAt: now,
      makeupDate: '', makeupTime: '', hourKey: allocations?.[0]?.hourKey, hourAllocations: allocations,
      durationHours: freeMinutes / 60, makeupMethod: 'lesson', settlement: 'waived',
      createdBy: 'admin', reason: waiveReason.trim() || undefined, status: 'approved', approvedAt: now,
      completionStatus: 'completed', completedHours: 0,
    };
    setBusy(true); setError('');
    try { await saveMakeup(request); setRecentIds(ids => [...ids, request.id]); setMessage(`${start.slice(0, 7)} 미등록 보충 ${formatMakeupDuration(freeMinutes / 60)}을 소멸 처리했습니다.`); setWaiveOpen(false); setWaiveReason(''); }
    catch (reason) { showError((reason as Error).message); }
    finally { setBusy(false); }
  }
  return <div className={styles.planner}>
    <div className={styles.summary}><strong>남은 수업 보충 {formatMakeupDuration(summary.remaining)}</strong><span>총 {formatMakeupDuration(summary.total)} · 완료 {formatMakeupDuration(summary.completed)}{summary.assignment > 0 && ` · 과제 대체 중 ${formatMakeupDuration(summary.assignment)}`}{summary.waived > 0 && ` · 소멸 ${formatMakeupDuration(summary.waived)}`} · 등록 {formatMakeupDuration(summary.registered)}</span></div>
    {message && <p role="status" className={styles.success}>{message}</p>}
    {monthly && actor === 'admin' && <div className={styles.monthActions}><div><strong>{Number(start.slice(5, 7))}월 미등록 {formatMakeupDuration(freeMinutes / 60)}</strong><small>이미 등록한 보충은 유지됩니다. 취소하면 다시 처리할 수 있어요.</small></div><button type="button" disabled={busy || freeMinutes < 1} onClick={assignMonth}>미등록 전부 과제로 대체</button><button type="button" disabled={busy || freeMinutes < 1} onClick={() => setWaiveOpen(true)}>미등록 시간 소멸</button></div>}
    {waiveOpen && <div className={styles.waiveConfirm} role="group" aria-label="월간 보충 시간 소멸 확인"><strong>{student?.name} · {start.slice(0, 7)} 미등록 {formatMakeupDuration(freeMinutes / 60)} 소멸</strong><p>소멸하면 남은 보충 시간에서 빠집니다. 등록된 보충 계획은 그대로 남아요.</p><label>사유 (선택)<input maxLength={200} value={waiveReason} onChange={event => setWaiveReason(event.target.value)} placeholder="예: 월말 정리" /></label><div><button type="button" disabled={busy} onClick={() => setWaiveOpen(false)}>취소</button><button type="button" disabled={busy} onClick={() => void waiveMonth()}>{busy ? '저장 중…' : '소멸 확정'}</button></div></div>}
    {!selectedKey && (slots.length === 0 ? <p className={styles.empty}>이 기간에 보충이 필요한 지난 수업일이 없습니다.</p> : <div className={styles.days}>{days.map(date => <div className={styles.day} key={date}>
      <strong className={styles.date}>{date} 결석 · 2시간</strong><div className={styles.slots}>{slots.filter(slot => slot.date === date).map(slot => {
        const free = makeupSlotAvailableMinutes(slot);
        return <button type="button" key={slot.key} className={`${styles.slot} ${free < 60 ? styles.planned : ''} ${selectedKey === slot.key ? styles.selected : ''}`} disabled={busy || !free} onClick={() => select(slot.key)} aria-label={`${date} ${slot.hour}번째 시간, 미등록 ${formatMakeupDuration(free / 60)}, 보충 등록`}>
          <span className={styles.hour}>{slot.hour}시간차</span><b>{free ? `${formatMakeupDuration(free / 60)} 등록 가능` : slot.reservations?.some(item => item.request.settlement === 'waived') ? '소멸 처리' : '등록됨'}</b><small>{free < 60 ? `처리 ${formatMakeupDuration((60 - free) / 60)}` : '날짜·시간 또는 과제 선택'}</small>
        </button>;
      })}</div></div>)}</div>)}
    {!selectedKey && actor === 'admin' && <button type="button" className={styles.directButton} disabled={busy} onClick={() => select('manual')}>+ 보충 직접 등록</button>}
    {selectedKey && <form ref={formRef} className={styles.form} onSubmit={submit} noValidate>
      <div className={styles.formHeading}><strong>{manual ? '보충 직접 등록' : `${selected?.date || ''} 결석분`} · {editing ? '수정' : '등록'}</strong><button type="button" disabled={busy} onClick={() => { setSelectedKey(null); setEditingId(null); }}>닫기</button></div>
      <fieldset className={styles.fields} disabled={busy}>
        <div className={styles.methodChoices} role="group" aria-label="보충 방법"><button type="button" aria-pressed={method === 'lesson'} className={method === 'lesson' ? styles.activeMethod : ''} onClick={() => setMethod('lesson')}>보충 수업</button><button type="button" aria-pressed={method === 'assignment'} className={method === 'assignment' ? styles.activeMethod : ''} onClick={() => setMethod('assignment')}>과제로 대체</button></div>
        {method === 'lesson' && <>
          <div className={styles.twoFields}>
            <label>보충 날짜<input required type="date" min={actor === 'student' ? koreanDateStr() : undefined} value={makeupDate} onChange={event => changeDate(event.target.value)} /></label>
            <div className={styles.timeField}><span id={timeLabelId}>시작 시간</span><div className={styles.timeSelects} role="group" aria-labelledby={timeLabelId}>
              <select required aria-label="시작 시" value={makeupTime.split(':')[0] || ''} onChange={event => { setMakeupTime(event.target.value ? `${event.target.value}:${makeupTime.split(':')[1] || '00'}` : ''); setCustomTime(true); setError(''); }}><option value="">시 선택</option>{Array.from({ length: 24 }, (_, hour) => <option key={hour} value={String(hour).padStart(2, '0')}>{hour}시</option>)}</select>
              <select aria-label="시작 분" disabled={!makeupTime} value={makeupTime.split(':')[1] || '00'} onChange={event => { setMakeupTime(`${makeupTime.split(':')[0]}:${event.target.value}`); setCustomTime(true); setError(''); }}>{Array.from({ length: 60 }, (_, minute) => <option key={minute} value={String(minute).padStart(2, '0')}>{String(minute).padStart(2, '0')}분</option>)}</select>
            </div></div>
          </div>
          <div className={styles.scheduleHint}>{defaultSchedule ? <><span>{defaultSchedule.source === 'day' ? '정규' : '기본'} 수업 {defaultSchedule.start} ~ {defaultSchedule.end} · {customTime ? '종료 후 보충을 권장해요' : '종료 후로 자동 설정'}</span>{customTime && <button type="button" onClick={() => { setMakeupTime(defaultSchedule.end); setCustomTime(false); setError(''); }}>수업 종료 후로</button>}</> : <span>등록된 수업 시간이 없어 시작 시·분을 직접 선택해 주세요.</span>}</div>
        </>}
        <div className={`${styles.twoFields} ${styles.durationFields}`}><label>보충 시간<input required type="number" min="0" step="any" inputMode="decimal" value={duration} onChange={event => setDuration(event.target.value)} /></label><label>시간 단위<select value={unit} onChange={event => { const next = event.target.value as typeof unit; if (Number.isFinite(minutes) && duration.trim()) setDuration(String(next === 'minutes' ? Math.round(minutes) : Number((minutes / 60).toFixed(8)))); setUnit(next); }}><option value="hours">시간</option><option value="minutes">분</option></select></label></div>
        <p className={styles.hint}>예: 0.5시간 = 30분, 1.5시간 = 1시간 30분{!manual && ` · 등록 가능 ${formatMakeupDuration(availableMinutes / 60)}`}</p>
        {method === 'assignment' && <><label>대체할 과제<input required value={assignmentText} maxLength={200} placeholder="예: 단어 20개 암기 후 제출" onChange={event => setAssignmentText(event.target.value)} /></label><label>과제 제출 예정일 (선택)<input type="date" min={actor === 'student' ? koreanDateStr() : undefined} value={assignmentDueDate} onChange={event => setAssignmentDueDate(event.target.value)} /></label></>}
        {method === 'lesson' && makeupDate && endTime && <div className={styles.schedulePreview} aria-live="polite"><span>보충 예정</span><strong>{makeupDate.replaceAll('-', '.')} · {makeupTime} ~ {endTime}</strong><span>{formatMakeupDuration(minutes / 60)} 수업</span></div>}
        <label>메모 (선택)<input value={reason} maxLength={200} placeholder="선생님께 전할 내용" onChange={event => setReason(event.target.value)} /></label>
        {error && <p ref={errorRef} tabIndex={-1} className={styles.error} role="alert">{error}</p>}
        <div className={styles.actions}>{editing && <button type="button" className={styles.remove} onClick={() => void remove(editing)}>등록 취소</button>}<button className={styles.save}>{busy ? '저장 중…' : editing ? '수정 저장' : actor === 'admin' ? '이 일정으로 등록' : '이 일정으로 신청'}</button></div>
      </fieldset>
    </form>}
    {!selectedKey && error && <p className={styles.error} role="alert">{error}</p>}
    {visibleRequests.length > 0 && <div className={styles.history}><strong>등록된 보충·월간 처리</strong>{visibleRequests.map(request => <div key={request.id} className={styles.historyRow}><div><b>{makeupHourLabel(request)}</b><p>{makeupRequestDescription(request)}</p>{request.reason && <small>{request.reason}</small>}</div>{actor === 'admin' && request.settlement === 'waived' && request.completionStatus !== 'cancelled' ? <button type="button" disabled={busy} onClick={() => void remove(request)}>소멸 취소</button> : !request.settlement && (actor === 'admin' || request.status === 'pending') && request.completionStatus !== 'cancelled' && request.status !== 'rejected' && <button type="button" disabled={busy} onClick={() => select(request.hourKey || slots.find(slot => slot.reservations?.some(item => item.request.id === request.id))?.key || 'manual', request)}>수정</button>}</div>)}</div>}
  </div>;
}
