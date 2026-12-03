'use client';

import { useEffect, useMemo, useState } from 'react';
import type { PracticeQuestion } from '@/lib/practice-bridge/quiz';
import type { Student, TestRecord } from '@/lib/types';
import styles from './practice-questions.module.css';

const courses = ['GK001','GK002','GK003','GK004','GR101','GR102','GR103','GR201'];
const labels = { word: '단어', sentence: '문장', application: '실제 활용 문장 작성' } as const;
type Kind = keyof typeof labels;
type Mode = 'materials' | 'student';
const collectionFor = (mode: Mode) => mode === 'materials' ? 'practiceQuestions' : 'studentPracticeQuestions';

export default function PracticeQuestionManager({ students, progressRecords }: { students: Student[]; progressRecords: TestRecord[] }) {
  const [mode, setMode] = useState<Mode>('materials');
  const [commonBank, setCommonBank] = useState<Record<string, PracticeQuestion>>({});
  const [studentBank, setStudentBank] = useState<Record<string, PracticeQuestion>>({});
  const [studentId, setStudentId] = useState('');
  const [studentSearch, setStudentSearch] = useState('');
  const [courseId, setCourseId] = useState('GK003');
  const [time, setTime] = useState(3);
  const [kind, setKind] = useState<Kind>('word');
  const [prompt, setPrompt] = useState('');
  const [answer, setAnswer] = useState('');
  const [distractors, setDistractors] = useState('');
  const [explanation, setExplanation] = useState('');
  const [selectedWords, setSelectedWords] = useState<string[]>([]);
  const [editingId, setEditingId] = useState('');
  const [message, setMessage] = useState('');
  const [saving, setSaving] = useState(false);
  const sortedStudents = useMemo(() => [...students].sort((a, b) => a.name.trim().localeCompare(b.name.trim(), 'ko')), [students]);
  const visibleStudents = sortedStudents.filter(student => student.name.trim().toLocaleLowerCase().includes(studentSearch.trim().toLocaleLowerCase()));
  const common = useMemo(() => Object.values(commonBank).filter(item => item.courseId === courseId && item.time === time).sort((a,b) => b.createdAt.localeCompare(a.createdAt)), [commonBank, courseId, time]);
  const personal = useMemo(() => Object.values(studentBank).filter(item => item.studentId === studentId && item.courseId === courseId && item.time === time).sort((a,b) => b.createdAt.localeCompare(a.createdAt)), [studentBank, studentId, courseId, time]);
  const questions = mode === 'materials' ? common : personal;
  const words = [...new Set([...common, ...personal].filter(item => item.kind === 'word').map(item => item.answer))];
  const baseCount = courseId === 'GK003' && time === 3 ? 15 : 0;
  const readyCount = Math.min(15, baseCount + common.length + (mode === 'student' ? personal.length : 0));

  useEffect(() => {
    const load = async (collection: string) => {
      const response = await fetch(`/api/db?path=lms/${collection}`, { cache: 'no-store' });
      if (!response.ok) throw new Error('문제를 불러오지 못했어요.');
      const data = await response.json();
      return data && typeof data === 'object' ? data as Record<string, PracticeQuestion> : {};
    };
    Promise.all([load('practiceQuestions'), load('studentPracticeQuestions')])
      .then(([commonData, studentData]) => { setCommonBank(commonData); setStudentBank(studentData); })
      .catch(error => setMessage(error.message));
  }, []);

  function clear() { setEditingId(''); setPrompt(''); setAnswer(''); setDistractors(''); setExplanation(''); setSelectedWords([]); }
  function changeMode(next: Mode) { setMode(next); clear(); setMessage(''); }
  function chooseStudent(id: string) {
    setStudentId(id); clear(); setMessage('');
    const approved = progressRecords.filter(record => record.studentId === id && record.kind === 'course-progress' && record.status === 'confirmed' && record.courseId && record.time)
      .sort((a, b) => (b.confirmedAt || b.submittedAt || b.date).localeCompare(a.confirmedAt || a.submittedAt || a.date))[0];
    setCourseId(approved?.courseId || 'GK003'); setTime(approved?.time || 3);
  }
  function edit(item: PracticeQuestion) {
    setEditingId(item.id); setKind(item.kind); setPrompt(item.prompt); setAnswer(item.answer);
    setDistractors((item.distractors || []).join('\n')); setExplanation(item.explanation || ''); setSelectedWords(item.vocabulary || []); setMessage('');
  }
  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault(); setMessage('');
    const choices = distractors.split(/\r?\n/).map(item => item.trim()).filter(Boolean);
    if (mode === 'student' && !studentId) { setMessage('문제를 풀 학생을 먼저 선택해 주세요.'); return; }
    if (!/^(GK|GR)\d{3}$/.test(courseId) || !Number.isInteger(time) || time < 1 || time > 35) { setMessage('과정은 GK/GR과 숫자 3자리, TIME은 1~35로 입력해 주세요.'); return; }
    if (!prompt.trim() || !answer.trim() || (kind !== 'application' && new Set([answer.trim(), ...choices]).size < 3)) {
      setMessage(kind === 'application' ? '문제와 정답 문장을 입력해 주세요.' : '문제, 정답, 서로 다른 오답 2개를 입력해 주세요.'); return;
    }
    if (kind === 'application' && selectedWords.some(word => !answer.toLowerCase().includes(word.toLowerCase()))) {
      setMessage('선택한 활용 어휘를 정답 문장에 포함해 주세요.'); return;
    }
    const currentBank = mode === 'materials' ? commonBank : studentBank;
    const item: PracticeQuestion = { id: editingId || `practice-${crypto.randomUUID()}`, courseId, time, ...(mode === 'student' ? { studentId } : {}), kind, prompt: prompt.trim(), answer: answer.trim(),
      distractors: kind === 'application' ? [] : choices.slice(0, 2), vocabulary: kind === 'application' ? selectedWords : [], explanation: explanation.trim(), createdAt: editingId ? currentBank[editingId].createdAt : new Date().toISOString() };
    setSaving(true);
    try {
      const response = await fetch('/api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: `lms/${collectionFor(mode)}/${item.id}`, data: item, method: 'PUT' }) });
      if (!response.ok || !(await response.json()).ok) throw new Error('저장하지 못했어요. 다시 시도해 주세요.');
      if (mode === 'materials') setCommonBank(current => ({ ...current, [item.id]: item }));
      else setStudentBank(current => ({ ...current, [item.id]: item }));
      clear(); setMessage(mode === 'materials' ? '공통 학습 문제를 저장했어요.' : '학생별 시험 문제를 저장했어요.');
    } catch (error) { setMessage((error as Error).message); } finally { setSaving(false); }
  }
  async function remove(item: PracticeQuestion) {
    if (!window.confirm('이 문제를 삭제할까요?')) return;
    setSaving(true); setMessage('');
    try {
      const response = await fetch('/api/db', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ path: `lms/${collectionFor(mode)}/${item.id}`, method: 'DELETE' }) });
      if (!response.ok || !(await response.json()).ok) throw new Error('삭제하지 못했어요.');
      const withoutItem = (current: Record<string, PracticeQuestion>) => { const next = { ...current }; delete next[item.id]; return next; };
      if (mode === 'materials') setCommonBank(withoutItem); else setStudentBank(withoutItem);
      if (editingId === item.id) clear(); setMessage('문제를 삭제했어요.');
    } catch (error) { setMessage((error as Error).message); } finally { setSaving(false); }
  }
  const activeLabel = mode === 'materials' ? '학습 자료 문제' : '학생별 시험 문제';
  return <section className={styles.panel}>
    <header><h2>연습 퀴즈 문제 만들기</h2><p>공통 학습 자료와 학생별 시험 문제를 따로 관리합니다.</p></header>
    <div className={styles.modeTabs} role="tablist" aria-label="문제 관리 방식">
      <button type="button" role="tab" aria-selected={mode === 'materials'} className={mode === 'materials' ? styles.activeMode : ''} onClick={() => changeMode('materials')}>학습 자료 업데이트</button>
      <button type="button" role="tab" aria-selected={mode === 'student'} className={mode === 'student' ? styles.activeMode : ''} onClick={() => changeMode('student')}>학생별 시험 문제 추가</button>
    </div>
    <div role="tabpanel" className={styles.modeBody}>
      <div className={styles.modeIntro}><h3>{mode === 'materials' ? '과정·TIME 공통 문제' : '지정 학생의 시험 문제'}</h3><p>{mode === 'materials' ? '해당 진도를 공부하는 모든 학생에게 적용됩니다.' : '선택한 학생에게 먼저 제시하고, 남은 문제는 같은 TIME의 공통 문제로 채웁니다.'}</p></div>
      <div className={styles.filters}>
        {mode === 'student' && <>
          <label>이름 검색<input className={styles.studentSearch} type="search" value={studentSearch} onChange={event => {
            const query = event.target.value;
            setStudentSearch(query);
            if (studentId && !students.find(student => student.id === studentId)?.name.trim().toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) chooseStudent('');
          }} placeholder="학생 이름" /></label>
          <label>학생<select value={studentId} onChange={event => chooseStudent(event.target.value)}><option value="">학생 선택 ({visibleStudents.length}명)</option>{visibleStudents.map(student => <option key={student.id} value={student.id}>{student.name.trim()}</option>)}</select></label>
        </>}
        <label>과정<input list="practice-courses" value={courseId} onChange={event => { setCourseId(event.target.value.toUpperCase()); clear(); }} maxLength={5} /><datalist id="practice-courses">{courses.map(course => <option key={course} value={course} />)}</datalist></label>
        <label>TIME<input type="number" min="1" max="35" value={time} onChange={event => { setTime(Math.min(35, Math.max(1, Number(event.target.value) || 1))); clear(); }} /></label>
        <strong className={readyCount >= 15 ? styles.ready : styles.pending}>{mode === 'student' && studentId ? `지정 ${personal.length}개 · ` : ''}{readyCount}/15문제 {readyCount >= 15 ? '준비 완료' : '준비 중'}</strong>
      </div>
      {mode === 'student' && !studentId ? <p className={styles.empty}>학생을 선택하면 그 학생의 문제를 추가할 수 있어요.</p> : <>
        <form onSubmit={save} className={styles.form}>
          <h3>{editingId ? `${activeLabel} 수정` : `${activeLabel} 추가`}</h3>
          <div className={styles.types}>{(Object.keys(labels) as Kind[]).map(value => <button key={value} type="button" className={kind === value ? styles.selected : ''} onClick={() => { setKind(value); setSelectedWords([]); }}>{labels[value]}</button>)}</div>
          <label>문제 문구<textarea value={prompt} onChange={event => setPrompt(event.target.value)} maxLength={300} placeholder={kind === 'application' ? '예: 오늘 날씨를 두 문장으로 써 보세요.' : kind === 'sentence' ? '예: “나는 맑은 날을 좋아해.”를 영어로 고르세요.' : '예: “맑은”의 영어 단어는?'} required /></label>
          <label>{kind === 'application' ? '정답 예시 문장' : '정답'}<input value={answer} onChange={event => setAnswer(event.target.value)} maxLength={300} placeholder={kind === 'application' ? '예: It is sunny today. I like sunny days.' : '영어 정답'} required /></label>
          {kind !== 'application' && <label>오답 보기 2개<textarea value={distractors} onChange={event => setDistractors(event.target.value)} placeholder={'한 줄에 하나씩\n예: cloudy\nsnowy'} required /></label>}
          {kind === 'application' && <fieldset><legend>반드시 활용할 어휘 선택 (선택)</legend>{words.length ? words.map(word => <label key={word} className={styles.check}><input type="checkbox" checked={selectedWords.includes(word)} onChange={event => setSelectedWords(event.target.checked ? [...selectedWords, word] : selectedWords.filter(item => item !== word))} />{word}</label>) : <small>이 TIME에 단어 문제를 먼저 등록하면 어휘를 고를 수 있어요.</small>}</fieldset>}
          <label>풀이 설명 (선택)<input value={explanation} onChange={event => setExplanation(event.target.value)} maxLength={300} placeholder="정답을 확인한 뒤 학생에게 보여줄 설명" /></label>
          <div className={styles.actions}><button type="submit" disabled={saving}>{saving ? '저장 중…' : editingId ? '수정 저장' : mode === 'materials' ? '학습 자료에 추가' : '이 학생에게 추가'}</button>{editingId && <button type="button" onClick={clear}>취소</button>}</div>
          {message && <p role="status">{message}</p>}
        </form>
        <div className={styles.list}><h3>{mode === 'materials' ? '공통 학습 문제' : '이 학생의 시험 문제'} {questions.length}개</h3>{questions.length === 0 ? <p>이 TIME에 등록한 문제가 없어요.</p> : questions.map(item => <article key={item.id}><div><strong>{labels[item.kind]}</strong><p>{item.prompt}</p><small>정답: {item.answer}{item.vocabulary?.length ? ` · 활용 어휘: ${item.vocabulary.join(', ')}` : ''}</small></div><div className={styles.actions}><button type="button" onClick={() => edit(item)}>수정</button><button type="button" onClick={() => void remove(item)} disabled={saving}>삭제</button></div></article>)}</div>
      </>}
    </div>
  </section>;
}
