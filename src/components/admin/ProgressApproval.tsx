'use client';

import { useState } from 'react';
import { useStore } from '@/lib/store';
import { getWeekKey, koreanDateStr } from '@/lib/utils';
import { isCourseProgressRecord, parseScore, validProgress, volumeForTime, type CourseProgressRecord } from '@/lib/course-progress-record';
import styles from './progress-approval.module.css';

export default function ProgressApproval() {
  const { state, dispatch } = useStore();
  const records = state.testRecords.filter(isCourseProgressRecord).sort((a, b) => (b.submittedAt || b.date).localeCompare(a.submittedAt || a.date));
  const pending = records.filter(record => record.status === 'pending');
  const approved = records.filter(record => record.status === 'confirmed');
  const rejected = records.filter(record => record.status === 'rejected');
  const [selectedId, setSelectedId] = useState('');
  const [studentId, setStudentId] = useState('');
  const [courseId, setCourseId] = useState('GK003');
  const [time, setTime] = useState('3');
  const [bookCourseId, setBookCourseId] = useState('GK003');
  const [bookTime, setBookTime] = useState('');
  const [computerScore, setComputerScore] = useState('');
  const [paperScore, setPaperScore] = useState('');
  const [unitAssessmentScore, setUnitAssessmentScore] = useState('');
  const [reviewNote, setReviewNote] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const selected = records.find(record => record.id === selectedId);

  function choose(record: CourseProgressRecord) {
    setSelectedId(record.id); setStudentId(record.studentId); setCourseId(record.courseId);
    setTime(String(record.time)); setComputerScore(record.computerScore?.toString() ?? '');
    setBookCourseId(record.bookCourseId || record.courseId); setBookTime(record.bookTime?.toString() ?? '');
    setPaperScore(record.paperScore?.toString() ?? ''); setUnitAssessmentScore(record.unitAssessmentScore?.toString() ?? ''); setReviewNote(record.reviewNote || '');
    setError(''); setNotice('');
  }
  function reset() {
    setSelectedId(''); setStudentId(''); setCourseId('GK003'); setTime('3'); setBookCourseId('GK003'); setBookTime('');
    setComputerScore(''); setPaperScore(''); setUnitAssessmentScore(''); setReviewNote(''); setError('');
  }
  function save(approve: boolean, reject = false) {
    const student = state.students.find(item => item.id === studentId);
    const normalizedCourse = courseId.trim().toUpperCase();
    const nextTime = Number(time);
    const normalizedBookCourse = bookCourseId.trim().toUpperCase();
    const nextBookTime = bookTime ? Number(bookTime) : null;
    const computer = parseScore(computerScore);
    const paper = parseScore(paperScore);
    const unitAssessment = parseScore(unitAssessmentScore);
    if (!student || !validProgress(normalizedCourse, nextTime) || (nextBookTime !== null && !validProgress(normalizedBookCourse, nextBookTime)) || computer === undefined || paper === undefined || unitAssessment === undefined) {
      setError('학생, 컴퓨터·책 단계와 TIME 01–35, 시험 점수 0–100을 확인하세요.'); return;
    }
    const record: CourseProgressRecord = {
      ...(selected || {}), id: selected?.id || `progress-${crypto.randomUUID()}`,
      kind: 'course-progress', studentId: student.id, studentName: student.name,
      courseId: normalizedCourse, time: nextTime, volume: volumeForTime(nextTime),
      bookCourseId: nextBookTime === null ? null : normalizedBookCourse, bookTime: nextBookTime,
      computerScore: computer, paperScore: paper, unitAssessmentScore: unitAssessment, reviewNote: reviewNote.trim(),
      subject: selected?.subject === '책 진도' ? '책 진도' : '컴퓨터 진도 · 단계별 시험', score: null, maxScore: 100,
      submittedByStudent: selected?.submittedByStudent ?? false,
      status: reject ? 'rejected' : approve ? 'confirmed' : 'pending',
      confirmedAt: approve ? new Date().toISOString() : undefined,
      week: selected?.week || getWeekKey(), date: selected?.date || koreanDateStr(),
      submittedAt: selected?.submittedAt || new Date().toISOString(),
    };
    dispatch({ type: selected ? 'UPDATE_TEST' : 'ADD_TEST', payload: record });
    reset();
    setNotice(reject ? `${student.name} 학생 기록을 거절했습니다.` : approve ? `${student.name} 학생 기록을 확정했습니다.` : '수정 내용을 승인 대기 상태로 저장했습니다.');
  }
  return <section className={styles.panel} aria-label="학생 진도와 단계별 시험 승인">
    <div className={styles.heading}><div><span>TEACHER REVIEW</span><h2>학생 진도 · 단계별 시험 승인</h2><p>학생 제출은 승인 전까지 최종 진도에 반영되지 않습니다. 시험 점수는 100점 만점으로 기록합니다.</p></div><strong>{pending.length}건 대기</strong></div>
    <div className={styles.layout}>
      <div className={styles.list}>
        <h3>승인 대기</h3>{pending.length ? pending.map(record => <button type="button" key={record.id} className={selectedId === record.id ? styles.selected : ''} onClick={() => choose(record)}><strong>{record.studentName} · {record.subject === '책 진도' ? `책 ${record.bookCourseId || record.courseId} TIME ${String(record.bookTime ?? record.time).padStart(2, '0')}` : `컴퓨터 ${record.courseId} TIME ${String(record.time).padStart(2, '0')}`}</strong><small>{record.subject === '책 진도' ? `메모 ${record.reviewNote || '없음'}` : `책 ${record.bookTime != null ? `${record.bookCourseId || record.courseId} TIME ${String(record.bookTime).padStart(2, '0')}` : '—'}`} · {record.date}</small></button>) : <p>대기 중인 제출이 없습니다.</p>}
        <h3>확정 기록 · {approved.length}건</h3>{approved.map(record => <button type="button" key={record.id} className={selectedId === record.id ? styles.selected : ''} onClick={() => choose(record)}><strong>{record.studentName} · {record.subject === '책 진도' ? '책' : '컴퓨터'} {record.subject === '책 진도' ? record.bookCourseId || record.courseId : record.courseId} TIME {String(record.subject === '책 진도' ? record.bookTime || record.time : record.time).padStart(2, '0')}</strong><small>책 {record.bookTime != null ? `${record.bookCourseId || record.courseId} TIME ${String(record.bookTime).padStart(2, '0')}` : '—'} · {record.reviewNote || '메모 없음'} · {record.date}</small></button>)}
        <h3>거절 · {rejected.length}건</h3>{rejected.map(record => <button type="button" key={record.id} className={selectedId === record.id ? styles.selected : ''} onClick={() => choose(record)}><strong>{record.studentName} · 거절</strong><small>{record.reviewNote || '메모 없음'} · {record.date}</small></button>)}
      </div>
      <div className={styles.editor}>
        <div className={styles.editorHeading}><h3>{selected ? `${selected.studentName} 기록 확인·수정` : '관리자 직접 등록'}</h3>{selected && <button type="button" onClick={reset}>새 기록</button>}</div>
        <div className={styles.fields}>
          <label>학생<select value={studentId} onChange={event => setStudentId(event.target.value)} disabled={!!selected}><option value="">학생 선택</option>{state.students.map(student => <option key={student.id} value={student.id}>{student.name} · {student.classGroup}</option>)}</select></label>
          <label>컴퓨터 단계<input value={courseId} onChange={event => setCourseId(event.target.value.toUpperCase())} maxLength={5} /></label>
          <label>현재 TIME<input type="number" inputMode="numeric" min="1" max="35" value={time} onChange={event => setTime(event.target.value)} /></label>
          <label>책 단계<input value={bookCourseId} onChange={event => setBookCourseId(event.target.value.toUpperCase())} maxLength={5} /></label>
          <label>책에서 끝낸 TIME<input type="number" inputMode="numeric" min="1" max="35" placeholder="선택" value={bookTime} onChange={event => setBookTime(event.target.value)} /></label>
          <label>컴퓨터 프로그램 단계별 시험 점수<input type="number" inputMode="numeric" min="0" max="100" placeholder="선택" value={computerScore} onChange={event => setComputerScore(event.target.value)} /></label>
          <label>종이 시험 점수<input type="number" inputMode="numeric" min="0" max="100" placeholder="선택" value={paperScore} onChange={event => setPaperScore(event.target.value)} /></label>
          <label>단원 평가 시험 점수<input type="number" inputMode="numeric" min="0" max="100" placeholder="선택" value={unitAssessmentScore} onChange={event => setUnitAssessmentScore(event.target.value)} /></label>
          <label className={styles.full}>선생님 메모<input value={reviewNote} onChange={event => setReviewNote(event.target.value)} placeholder="수정 사유 또는 확인 메모" /></label>
        </div>
        {error && <p role="alert" className={styles.error}>{error}</p>}{notice && <p role="status" className={styles.notice}>{notice}</p>}
        <div className={styles.actions}>{selected && <button type="button" className={styles.save} onClick={() => save(false)}>수정만 저장 · 승인 대기</button>}{selected && selected.status !== 'rejected' && <button type="button" className={styles.reject} onClick={() => save(false, true)}>거절</button>}<button type="button" className={styles.approve} onClick={() => save(true)}>{selected?.status === 'confirmed' ? '수정 후 확정' : selected ? '수정 후 승인' : '관리자 입력 · 확정'}</button></div>
      </div>
    </div>
  </section>;
}
