'use client';

import { useState } from 'react';
import { useParams } from 'next/navigation';
import { Check, Pencil } from 'lucide-react';
import StudentRecordingLink from '@/components/StudentRecordingLink';
import { useStore } from '@/lib/store';
import type { DayHomework, HomeworkDay } from '@/lib/types';
import { getDayFromDate, getWeekKey, koreanDateStr } from '@/lib/utils';
import { homeworkReceivedDate } from '@/lib/homework-dates';
import styles from './homework.module.css';

type Category = 'computer' | 'textbook' | 'vocabulary' | 'other';
const categories: { key: Category; label: string; unit: string; hint: string }[] = [
  { key: 'computer', label: '컴퓨터', unit: 'TIME', hint: '예: 03' },
  { key: 'textbook', label: '교재', unit: 'TIME', hint: '예: 03' },
  { key: 'vocabulary', label: '단어', unit: '개', hint: '예: 10' },
  { key: 'other', label: '문법', unit: 'TIME', hint: '예: 03' },
];
const emptyValues = (): Record<Category, string> => ({ computer: '', textbook: '', vocabulary: '', other: '' });
const numericValue = (value: string) => /^(?:TIME\s*)?(\d+)(?:개)?$/i.exec(value.trim())?.[1] || null;

function homeworkText(homework: DayHomework): string {
  if (homework.simpleContent?.trim()) return homework.simpleContent.trim();
  return [
    homework.computer && `컴퓨터 ${homework.computer}`,
    homework.textbook && `교재 ${homework.textbook}`,
    homework.vocabulary && `단어 ${homework.vocabulary}`,
    homework.other && `문법 ${homework.other}`,
  ].filter(Boolean).join(' · ');
}

function dateLabel(value: string): string {
  const [year, month, day] = value.split('-');
  return `${year}.${Number(month)}.${Number(day)}`;
}

export default function StudentHomeworkPage() {
  const { id } = useParams<{ id: string }>();
  const { state, dispatch } = useStore();
  const student = state.students.find(item => item.id === id);
  const [selectedCategories, setSelectedCategories] = useState<Category[]>([]);
  const [values, setValues] = useState<Record<Category, string>>(emptyValues);
  const [legacyContent, setLegacyContent] = useState('');
  const [legacyEditing, setLegacyEditing] = useState(false);
  const [dueDate, setDueDate] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const today = koreanDateStr();
  const homeworks = state.dayHomeworks
    .filter(homework => homework.studentId === id && homework.status !== 'no_hw')
    .sort((a, b) => {
      const aDone = ['submitted', 'confirmed', 'approved'].includes(a.status);
      const bDone = ['submitted', 'confirmed', 'approved'].includes(b.status);
      return Number(aDone) - Number(bDone)
        || (a.expectedSubmitDate || homeworkReceivedDate(a)).localeCompare(b.expectedSubmitDate || homeworkReceivedDate(b))
        || a.submittedAt.localeCompare(b.submittedAt);
    });
  const editingHomework = homeworks.find(homework => homework.id === editingId);
  const resetForm = () => { setSelectedCategories([]); setValues(emptyValues()); setLegacyContent(''); setLegacyEditing(false); setDueDate(''); setEditingId(null); setFormError(''); };

  const saveHomework = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = legacyContent.trim();
    if (legacyEditing ? !trimmed : selectedCategories.length === 0) { setFormError(legacyEditing ? '숙제 내용을 적어 주세요.' : '숙제 카테고리를 하나 이상 선택해 주세요.'); setMessage(''); return; }
    if (!legacyEditing && selectedCategories.some(category => !/^[0-9]{1,3}$/.test(values[category]) || Number(values[category]) < 1)) {
      setFormError('선택한 카테고리에 1~999 사이 숫자를 입력해 주세요.'); setMessage(''); return;
    }
    setFormError('');
    const existing = homeworks.find(homework => homework.id === editingId);
    const receivedDate = existing ? homeworkReceivedDate(existing) : today;
    const expectedSubmitDate = dueDate || today;
    if (expectedSubmitDate < receivedDate) {
      setFormError('완료 예정일은 숙제를 받은 날 이후로 골라 주세요.');
      return;
    }
    if (existing && ['submitted', 'confirmed', 'approved'].includes(existing.status)) {
      setFormError('이미 완료한 숙제는 수정할 수 없어요.');
      return;
    }
    const week = existing?.week || getWeekKey(new Date(`${today}T12:00:00+09:00`));
    const day: HomeworkDay = existing?.day || getDayFromDate(today) || 'mon';
    if (!existing) {
      const sameDay = state.dayHomeworks.find(homework => homework.studentId === id && homework.week === week && homework.day === day);
      if (sameDay) {
        setFormError('오늘 등록한 숙제가 있어요. 아래에서 수정해 주세요.');
        return;
      }
    }
    const record: DayHomework = {
      ...(existing || {}),
      id: existing?.id || `h${crypto.randomUUID()}`,
      studentId: id,
      studentName: student?.name || '',
      week,
      day,
      computer: !legacyEditing && selectedCategories.includes('computer') ? `TIME ${values.computer}` : '',
      textbook: !legacyEditing && selectedCategories.includes('textbook') ? `TIME ${values.textbook}` : '',
      vocabulary: !legacyEditing && selectedCategories.includes('vocabulary') ? `${Number(values.vocabulary)}개` : '',
      other: !legacyEditing && selectedCategories.includes('other') ? `TIME ${values.other}` : '',
      simpleContent: legacyEditing ? trimmed : '',
      homeworkCategories: undefined,
      submittedAt: existing?.submittedAt || new Date().toISOString(),
      status: 'pending',
      receivedDate,
      expectedSubmitDate,
      agreedAt: undefined,
      completedAt: undefined,
      approvedAt: undefined,
      note: undefined,
      completionPreviousStatus: undefined,
      missedPreviousStatus: undefined,
    };
    dispatch({ type: existing ? 'UPDATE_HOMEWORK' : 'ADD_HOMEWORK', payload: record });
    resetForm();
    setMessage(existing ? '숙제를 수정했어요.' : '숙제를 등록했어요.');
  };

  const editHomework = (homework: DayHomework) => {
    setEditingId(homework.id);
    const active = categories.filter(category => homework[category.key]).map(category => category.key);
    const canEditNumbers = !homework.simpleContent?.trim() && active.every(category => numericValue(homework[category]) !== null);
    setLegacyEditing(!canEditNumbers);
    setLegacyContent(canEditNumbers ? '' : homeworkText(homework));
    setSelectedCategories(canEditNumbers ? active : []);
    setValues(Object.fromEntries(categories.map(category => [category.key, numericValue(homework[category.key]) || ''])) as Record<Category, string>);
    setDueDate(homework.expectedSubmitDate || '');
    setMessage('');
    setFormError('');
    document.getElementById('homework-form')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const completeHomework = (homework: DayHomework) => {
    if (!homework.expectedSubmitDate || ['submitted', 'confirmed', 'approved'].includes(homework.status)) return;
    dispatch({ type: 'COMPLETE_HOMEWORK', payload: {
      id: homework.id,
      note: `simple:${homeworkText(homework)}`,
      expectedSubmitDate: homework.expectedSubmitDate,
    } });
    setMessage('완료했어요! 선생님 확인을 기다려 주세요.');
  };

  return (
    <div className={styles.page}>
      <StudentRecordingLink />
      <form id="homework-form" className={styles.card} onSubmit={saveHomework} noValidate>
        <div className={styles.heading}>
          <div>
            <h1>{editingId ? '숙제 수정' : '숙제 등록'}</h1>
            <p>{legacyEditing ? '기존에 적은 숙제 내용을 수정하세요.' : '카테고리를 누르고 숫자만 입력하세요.'}</p>
          </div>
          <span className={styles.icon}>✏️</span>
        </div>
        {legacyEditing ? <label className={styles.field}>
          <span>기존 숙제 내용</span>
          <textarea value={legacyContent} onChange={event => { setLegacyContent(event.target.value); setFormError(''); }} rows={4} maxLength={1000} required />
        </label> : <div className={styles.categorySection}>
          <strong>숙제 카테고리 <small>여러 개 선택할 수 있어요</small></strong>
          <div className={styles.categoryButtons} role="group" aria-label="숙제 카테고리 선택">
            {categories.map(category => <button type="button" key={category.key} className={styles.categoryButton} aria-pressed={selectedCategories.includes(category.key)} onClick={() => { setSelectedCategories(current => current.includes(category.key) ? current.filter(key => key !== category.key) : [...current, category.key]); setFormError(''); }}>{category.label}<span>{category.unit}</span></button>)}
          </div>
          {selectedCategories.length > 0 && <div className={styles.numberFields}>
            {categories.filter(category => selectedCategories.includes(category.key)).map(category => <label key={category.key} className={styles.numberField}><span>{category.label} {category.unit}</span><input type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" value={values[category.key]} onChange={event => { setValues(current => ({ ...current, [category.key]: event.target.value.replace(/\D/g, '').slice(0, 3) })); setFormError(''); }} placeholder={category.hint} maxLength={3} required aria-label={`${category.label} ${category.unit} 숫자`} /></label>)}
          </div>}
        </div>}
        <label className={styles.field}>
          <span>완료 예정일 <small>(선택 · 비워 두면 오늘)</small></span>
          <input type="date" value={dueDate} min={editingHomework ? homeworkReceivedDate(editingHomework) : today} onChange={event => { setDueDate(event.target.value); setFormError(''); }} />
        </label>
        <div className={styles.formActions}>
          {editingId && <button type="button" className={styles.cancel} onClick={() => { resetForm(); setMessage(''); }}>취소</button>}
          <button type="submit" className={styles.primary}>{editingId ? '수정 저장' : '숙제 등록'}</button>
        </div>
        {formError && <p className={styles.formError} role="alert">{formError}</p>}
        {message && <p className={styles.message} role="status">{message}</p>}
      </form>

      <section className={styles.card} aria-labelledby="homework-list-title">
        <div className={styles.listHeading}>
          <h2 id="homework-list-title">완료 예정 숙제</h2>
          <span>{homeworks.length}개</span>
        </div>
        {homeworks.length === 0 ? (
          <p className={styles.empty}>등록한 숙제가 아직 없어요.</p>
        ) : (
          <ul className={styles.list}>
            {homeworks.map(homework => {
              const done = ['submitted', 'confirmed', 'approved'].includes(homework.status);
              const teacherConfirmed = ['confirmed', 'approved'].includes(homework.status);
              return (
                <li key={homework.id} className={styles.item}>
                  <div className={styles.itemText}>
                    <strong>{homeworkText(homework) || '숙제 내용 없음'}</strong>
                    <span>완료 예정 {homework.expectedSubmitDate ? dateLabel(homework.expectedSubmitDate) : '미등록'}</span>
                    {done && <small>{teacherConfirmed ? '완료 확인됨' : '선생님 확인 중'}</small>}
                  </div>
                  <div className={styles.itemActions}>
                    {!done && <>
                      <button type="button" className={styles.edit} onClick={() => editHomework(homework)} aria-label={`${homeworkText(homework)} 수정`}><Pencil size={15} /> <span>수정</span></button>
                      <button type="button" className={styles.complete} onClick={() => completeHomework(homework)} disabled={!homework.expectedSubmitDate}><Check size={17} /> 완료</button>
                    </>}
                    {done && <span className={styles.done}><Check size={16} /> 완료</span>}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
