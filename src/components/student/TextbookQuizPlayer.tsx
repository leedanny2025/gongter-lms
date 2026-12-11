'use client';

import { useEffect, useRef, useState, type DragEvent, type TouchEvent } from 'react';
import type { QuizLesson, QuizQuestion } from '@/lib/practice-bridge/quiz';
import type { TextbookDifficulty } from '@/lib/practice-bridge/textbook-settings';
import styles from './textbook-quiz-player.module.css';

type Answer = { questionId: string; selected: string[] };
type Review = { questionId: string; skill?: 'vocabulary' | 'structure' | 'story'; prompt: string; selected: string[]; expected: string[]; correct: boolean; explanation: string };
type Result = { score: number; correctCount: number; review: Review[]; returnUrl: string };
const defaultDifficulties: TextbookDifficulty[] = ['easy', 'standard', 'standard', 'challenge'];
const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase()
  .replace(/[‘’]/g, "'").replace(/[.!?]+$/g, '').replace(/\s+/g, ' ');

function correctAnswer(question: QuizQuestion, selected: string[], typedChallenge: boolean) {
  if (typedChallenge) return normalize(selected[0] || '') === normalize(question.answer[0]);
  if (question.type === 'write') return [question.answer[0], ...(question.acceptedAnswers || [])]
    .some(answer => normalize(selected[0] || '') === normalize(answer));
  return selected.length === question.answer.length && selected.every((part, index) => part === question.answer[index]);
}

export default function TextbookQuizPlayer({ studentId, ticket }: { studentId: string; ticket: string }) {
  const [lesson, setLesson] = useState<QuizLesson | null>(null);
  const [phase, setPhase] = useState<'loading' | 'stage' | 'question' | 'result' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [index, setIndex] = useState(0);
  const [difficulties, setDifficulties] = useState<TextbookDifficulty[]>(defaultDifficulties);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [showStory, setShowStory] = useState(false);
  const [streak, setStreak] = useState(0);
  const [xp, setXp] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState('');
  const [result, setResult] = useState<Result | null>(null);
  const [touchCard, setTouchCard] = useState<{ part: string; x: number; y: number } | null>(null);
  const attemptId = useRef('');
  const startedAt = useRef('');
  const suppressTouchClick = useRef(false);
  const touchStart = useRef({ x: 0, y: 0 });
  const touchGhost = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    void (async () => {
      try {
        const response = await fetch(`/api/practice-bridge?ticket=${encodeURIComponent(ticket)}`, {
          cache: 'no-store', signal: controller.signal,
        });
        const data = await response.json();
        if (!response.ok || !data.lesson) throw new Error(data.error || '문제를 불러오지 못했어요.');
        if (controller.signal.aborted) return;
        const loaded = data.lesson as QuizLesson;
        setLesson(loaded);
        setDifficulties(loaded.stageDifficulties || defaultDifficulties);
        attemptId.current = crypto.randomUUID();
        startedAt.current = new Date().toISOString();
        setPhase('stage');
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadError(error instanceof Error ? error.message : '문제를 불러오지 못했어요.');
        setPhase('error');
      }
    })();
    return () => controller.abort();
  }, [ticket]);

  const question = lesson?.questions[index];
  const stageIndex = Math.floor(index / 5);
  const stageCount = Math.ceil((lesson?.questions.length || 20) / 5);
  const difficulty = difficulties[stageIndex] || 'standard';
  const typedChallenge = difficulty === 'challenge' && question?.type === 'vocabulary';
  const taskParts = question?.prompt.split('\n\n') || [];
  const hasStory = taskParts.length >= 3;
  const task = hasStory ? taskParts.at(-1) : question?.prompt;
  const story = hasStory ? taskParts.slice(1, -1).join('\n\n') : '';
  const correct = question ? correctAnswer(question, selected, typedChallenge) : false;
  const canCheck = question && (question.type === 'write' || typedChallenge
    ? Boolean(selected[0]?.trim())
    : selected.length === (question.type === 'arrange' ? question.options.length : 1));
  const visibleOptions = question && (question.type === 'vocabulary' || question.type === 'listen') && difficulty === 'easy'
    ? question.options.filter(option => option === question.answer[0]
      || option === question.options.find(candidate => candidate !== question.answer[0]))
    : question?.options || [];

  function startStage() {
    setPhase('question');
    setShowStory(false);
  }

  function placeCard(part: string, position?: number) {
    if (!question || checked || !question.options.includes(part)) return;
    setSelected(current => {
      const remaining = current.filter(value => value !== part);
      const at = Math.min(position ?? remaining.length, remaining.length);
      return [...remaining.slice(0, at), part, ...remaining.slice(at)];
    });
  }

  function onCardDrop(event: DragEvent<HTMLElement>, position?: number, remove = false) {
    event.preventDefault(); event.stopPropagation();
    const part = event.dataTransfer.getData('text/plain');
    if (!question?.options.includes(part) || checked) return;
    if (remove) setSelected(current => current.filter(value => value !== part));
    else placeCard(part, position);
  }

  function onCardTouchEnd(event: TouchEvent<HTMLButtonElement>, part: string) {
    setTouchCard(null);
    const touch = event.changedTouches[0];
    if (Math.hypot(touch.clientX - touchStart.current.x, touch.clientY - touchStart.current.y) < 12) return;
    const target = document.elementFromPoint(touch.clientX, touch.clientY)?.closest<HTMLElement>('[data-card-drop]');
    if (!target) return;
    suppressTouchClick.current = true;
    window.setTimeout(() => { suppressTouchClick.current = false; }, 500);
    if (target.dataset.cardDrop === 'bank') setSelected(current => current.filter(value => value !== part));
    else placeCard(part, target.dataset.cardIndex === undefined ? undefined : Number(target.dataset.cardIndex));
  }

  function onCardTouchStart(event: TouchEvent<HTMLButtonElement>, part: string) {
    touchStart.current = { x: event.touches[0].clientX, y: event.touches[0].clientY };
    setTouchCard({ part, x: event.touches[0].clientX, y: event.touches[0].clientY });
  }

  function onCardTouchMove(event: TouchEvent<HTMLButtonElement>) {
    if (!touchGhost.current) return;
    touchGhost.current.style.left = `${event.touches[0].clientX}px`;
    touchGhost.current.style.top = `${event.touches[0].clientY}px`;
  }

  function check() {
    if (!canCheck || checked) return;
    setChecked(true);
    setStreak(current => correct ? current + 1 : 0);
    if (correct) setXp(current => current + (difficulty === 'challenge' ? 15 : 10));
  }

  async function next() {
    if (!lesson || !question || !checked || saving) return;
    const nextAnswers = [...answers, { questionId: question.id, selected }];
    if (nextAnswers.length < lesson.questions.length) {
      setAnswers(nextAnswers);
      setSelected([]);
      setChecked(false);
      setShowStory(false);
      setIndex(nextAnswers.length);
      if (nextAnswers.length % 5 === 0) setPhase('stage');
      return;
    }
    setSaving(true);
    setSaveError('');
    try {
      const response = await fetch('/api/practice-bridge', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticket, submission: {
          id: attemptId.current, startedAt: startedAt.current, contentVersion: lesson.version,
          difficulties, answers: nextAnswers,
        } }),
      });
      const data = await response.json();
      if (!response.ok || !data.record) throw new Error(data.error || '결과를 저장하지 못했어요.');
      setResult({ score: data.record.score, correctCount: data.record.quizCorrectCount,
        review: data.record.quizReview || [], returnUrl: data.returnUrl || `/student/${studentId}/practice` });
      setPhase('result');
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '결과를 저장하지 못했어요.');
    } finally { setSaving(false); }
  }

  const backUrl = `/student/${studentId}/practice`;
  if (phase === 'loading' || phase === 'error') return <main className={styles.shell}>
    <div className={styles.panel}><p>{phase === 'loading' ? '교재 퀴즈를 준비하고 있어요…' : loadError}</p>
      {phase === 'error' && <a className={styles.backLink} href={backUrl}>연습 퀴즈로 돌아가기</a>}</div>
  </main>;
  if (!lesson || !question) return null;

  const isGR = lesson.course_id.startsWith('GR');
  const stageNames = isGR ? ['영영 어휘', '스토리 단서', '이야기 완성', '종합 실력 확인']
    : lesson.course_id === 'GK005' ? ['단어 탐험', '문장 탐정', '문장 활용', '종합 실력 확인']
      : ['단어 탐험', '문장 탐정', '이야기 완성', '종합 실력 확인'];
  const levelNames: Record<TextbookDifficulty, string> = { easy: '🌱 쉬움', standard: '⭐ 보통', challenge: '🔥 도전' };
  const skillSummary = result?.review.reduce((summary, item) => {
    if (item.skill) {
      summary[item.skill].total++;
      if (item.correct) summary[item.skill].correct++;
    }
    return summary;
  }, { vocabulary: { correct: 0, total: 0 }, structure: { correct: 0, total: 0 }, story: { correct: 0, total: 0 } });
  return <main className={styles.shell}>
    <div className={styles.top}><a href={backUrl} aria-label="퀴즈 나가기">×</a>
      <div className={styles.track}><div style={{ width: `${(index + (checked ? 1 : 0)) / lesson.questions.length * 100}%` }} /></div>
      <strong>{index + 1} / {lesson.questions.length}</strong></div>
    <div className={styles.stats}><span>✦ {xp} XP</span><span>🔥 연속 정답 {streak}</span><span>{lesson.course_id} · {lesson.lesson_id}</span></div>

    {phase === 'stage' && <section className={styles.panel}>
      <span className={styles.badge}>STAGE {stageIndex + 1} / {stageCount}</span>
      <h1>{stageNames[stageIndex] || '마지막 도전'}</h1>
      <p>{stageIndex > 0 ? '한 단계를 완성했어요! ' : ''}이번 5문제는 관리자가 정한 <strong>{levelNames[difficulty]}</strong> 난이도예요.</p>
      <p className={styles.note}>{difficulty === 'easy' ? '힌트와 간단한 선택지로 익혀요.'
        : difficulty === 'challenge' ? '어휘를 직접 입력하고 필요한 힌트를 열어 보세요.' : '교재 문장을 읽고 스스로 답해 보세요.'}</p>
      <button className={styles.mainButton} onClick={startStage}>이 단계 시작하기 →</button>
    </section>}

    {phase === 'question' && <section className={styles.panel}>
      <span className={styles.badge}>{levelNames[difficulty]} · {stageNames[stageIndex]}</span>
      {hasStory && (difficulty !== 'challenge' || showStory
        ? <div className={styles.story}><strong>{isGR ? 'READ THE STORY' : '이야기 읽기'}</strong><p>{story}</p></div>
        : <button className={styles.storyButton} onClick={() => setShowStory(true)}>📖 이야기 힌트 보기</button>)}
      <h1 className={styles.task}>{task}</h1>
      {difficulty === 'easy' && question.type === 'vocabulary' && <p className={styles.hint}>💡 첫 글자: {question.answer[0][0]}</p>}
      {difficulty === 'easy' && question.type === 'write' && question.answer[0].split(/\s+/).length <= 2
        && <p className={styles.hint}>💡 첫 글자: {question.answer[0][0]}</p>}

      {question.type === 'write' ? <div>
        {difficulty === 'easy' && question.answer[0].split(/\s+/).length > 2 && !/[가-힣]/.test(question.answer[0])
          && <div className={styles.cards}>{question.answer[0].split(/\s+/).map((word, wordIndex) =>
          <button key={`${word}-${wordIndex}`} disabled={checked} onClick={() => setSelected([`${selected[0] || ''} ${word}`.trim()])}>{word}</button>)}</div>}
        <textarea aria-label="직접 쓴 답안" rows={3} value={selected[0] || ''} disabled={checked}
          onChange={event => setSelected([event.target.value])} placeholder="답을 직접 써 보세요" />
      </div> : question.type === 'arrange' ? <div>
        <p className={styles.note}>카드를 드래그해 순서를 만들어요. 모바일에서는 카드를 눌러도 됩니다.</p>
        <div className={styles.tray} data-card-drop="tray" aria-label="선택한 카드" aria-live="polite"
          onDragOver={event => event.preventDefault()} onDrop={event => onCardDrop(event)}>
          {selected.length === 0 && <span>{isGR && question.skill === 'story' ? '이야기 장면을 순서대로 놓아요' : '주어와 동사를 먼저 찾아요'}</span>}
          {selected.map((part, partIndex) => <button key={part} data-card-drop="tray" data-card-index={partIndex}
            draggable={!checked} disabled={checked}
            onDragStart={event => event.dataTransfer.setData('text/plain', part)}
            onDragOver={event => event.preventDefault()} onDrop={event => onCardDrop(event, partIndex)}
            onTouchStart={event => onCardTouchStart(event, part)} onTouchMove={onCardTouchMove}
            onTouchEnd={event => onCardTouchEnd(event, part)}
            onClick={() => { if (!suppressTouchClick.current) setSelected(current => current.filter((_, i) => i !== partIndex)); }}>
            {part}</button>)}
        </div>
        <div className={`${styles.cards} ${isGR && question.skill === 'story' ? styles.storyCards : ''}`}
          data-card-drop="bank" onDragOver={event => event.preventDefault()} onDrop={event => onCardDrop(event, undefined, true)}>
          {question.options.map(part => <button key={part} draggable={!checked && !selected.includes(part)} disabled={checked || selected.includes(part)}
            onDragStart={event => event.dataTransfer.setData('text/plain', part)}
            onTouchStart={event => onCardTouchStart(event, part)} onTouchMove={onCardTouchMove}
            onTouchEnd={event => onCardTouchEnd(event, part)}
            onClick={() => { if (!suppressTouchClick.current) placeCard(part); }}>
            {part}</button>)}
        </div>
        {touchCard && <div ref={touchGhost} className={styles.touchGhost}
          style={{ left: touchCard.x, top: touchCard.y }} aria-hidden="true">{touchCard.part}</div>}
      </div> : typedChallenge ? <div><label htmlFor="typed-answer">정답을 직접 입력해 보세요.</label>
        <input id="typed-answer" type="text" maxLength={200} autoComplete="off" value={selected[0] || ''}
          disabled={checked} onChange={event => setSelected([event.target.value])} /></div>
        : <div className={styles.choices}>{visibleOptions.map((option, optionIndex) =>
          <button key={option} aria-pressed={selected[0] === option} disabled={checked}
            className={selected[0] === option ? styles.picked : ''} onClick={() => setSelected([option])}>
            <span>{optionIndex + 1}</span>{option}</button>)}</div>}

      {checked && <div role="status" className={correct ? styles.success : styles.tryAgain}>
        <strong>{correct ? `✓ 정답! ${streak}문제 연속 성공` : '한 번 더 기억해요!'}</strong>
        <p>{question.explanation}</p>
      </div>}
      {saveError && <p role="alert" className={styles.error}>{saveError}</p>}
      <button className={styles.mainButton} disabled={checked ? saving : !canCheck} onClick={checked ? next : check}>
        {checked ? saving ? '결과 저장 중…' : index === lesson.questions.length - 1 ? '결과 보기 →' : '다음 문제 →' : '정답 확인'}
      </button>
    </section>}

    {phase === 'result' && result && <section className={styles.panel}>
      <span className={styles.badge}>PRACTICE COMPLETE</span><h1>오늘도 한 걸음 성장했어요! ✨</h1>
      <div className={styles.score}>{result.score}<small> / 100</small></div>
      <p>✦ {xp} XP · {result.correctCount} / {lesson.questions.length} 정답</p>
      <p>결과가 공터 LMS에 저장됐어요.</p>
      {skillSummary && <div className={styles.skillSummary}>
        {([['vocabulary', '어휘'], ['structure', '문장 구조'], ['story', '이야기 이해']] as const)
          .filter(([skill]) => skillSummary[skill].total > 0).map(([skill, name]) => <div key={skill}>
            <strong>{name}</strong><span>{skillSummary[skill].correct} / {skillSummary[skill].total}</span>
          </div>)}
      </div>}
      {result.review.some(item => !item.correct) && <div className={styles.review}><h2>다시 볼 문제</h2>
        {result.review.filter(item => !item.correct).map(item => <div key={item.questionId}>
          <strong>{item.prompt.split('\n\n').at(-1)}</strong><p>정답: {item.expected.join(' ')}</p></div>)}</div>}
      <a className={styles.backLink} href={result.returnUrl}>내 학습 화면으로 돌아가기 →</a>
    </section>}
  </main>;
}
