'use client';

import { useEffect, useRef, useState, type DragEvent, type TouchEvent } from 'react';
import type { QuizLesson, QuizQuestion } from '@/lib/practice-bridge/quiz';
import type { TextbookDifficulty } from '@/lib/practice-bridge/textbook-settings';
import { stageAt, textbookStages } from '@/lib/practice-bridge/textbook-stages';
import styles from './textbook-quiz-player.module.css';

type Answer = { questionId: string; selected: string[] };
type Review = { questionId: string; skill?: 'vocabulary' | 'structure' | 'story'; prompt: string; selected: string[]; expected: string[]; correct: boolean; explanation: string };
type Result = { score: number; correctCount: number; review: Review[]; returnUrl: string };
const defaultDifficulties: TextbookDifficulty[] = ['easy', 'standard', 'standard', 'challenge'];
const normalize = (value: string) => value.normalize('NFKC').trim().toLowerCase()
  .replace(/[‘’]/g, "'").replace(/[.!?]+$/g, '').replace(/\s+/g, ' ');

function answerText(question: QuizQuestion | undefined, expected: string[]) {
  if (question?.type === 'match' && question.matchLabels) return expected.map((word, i) => question.matchLabels?.[i] + ' ↔ ' + word).join('\n');
  return expected.join(' ');
}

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
  const [activeMatch, setActiveMatch] = useState<number | null>(null);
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
  const stageIndex = stageAt(index, lesson?.stageSizes);
  const stageCount = lesson?.stageSizes?.length ?? Math.ceil((lesson?.questions.length || 20) / 5);
  const difficulty = difficulties[stageIndex] || 'standard';
  const typedChallenge = difficulty === 'challenge' && question?.type === 'vocabulary' && !question.keepOptions;
  const taskParts = question?.prompt.split('\n\n') || [];
  const hasStory = taskParts.length >= 3;
  const task = hasStory ? taskParts.at(-1) : question?.prompt;
  const story = hasStory ? taskParts.slice(1, -1).join('\n\n') : '';
  const isFirstReading = hasStory && !lesson?.questions.slice(0, index)
    .some(previous => previous.prompt.split('\n\n').slice(1, -1).join('\n\n') === story);
  const correct = question ? correctAnswer(question, selected, typedChallenge) : false;
  const canCheck = question && (question.type === 'write' || typedChallenge
    ? Boolean(selected[0]?.trim())
    : question.type === 'match'
      ? question.matchLabels?.every((_, position) => Boolean(selected[position]))
      : selected.length === (question.type === 'arrange' ? question.options.length : 1));
  const visibleOptions = question?.options || [];

  function startStage() {
    setPhase('question');
  }

  function matchWord(word: string) {
    if (activeMatch === null || checked || !question?.matchLabels) return;
    setSelected(current => question.matchLabels!.map((_, position) =>
      position === activeMatch ? word : current[position] === word ? '' : current[position] || ''));
    setActiveMatch(null);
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
      setActiveMatch(null);
      setIndex(nextAnswers.length);
      if (stageAt(nextAnswers.length, lesson.stageSizes) !== stageIndex) setPhase('stage');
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
  const isGrammar = /^(Basic|Intermediate) /.test(lesson.course_id);
  const stageNames = lesson.stageSizes ? textbookStages.map(stage => stage.name) : isGrammar ? ['단어 짝 찾기', '문장 만들기', '표현 복습', '영어로 쓰기'] : isGR ? ['영어로 뜻 찾기', '이야기 속 문장', '사건의 단서 찾기', '내가 쓰는 한 문장']
    : ['단어 짝 찾기', '문장 만들기', '문장과 이야기', '영어 한 문장 쓰기'];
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
      <p>{lesson.stageSizes?.[stageIndex] ?? 5}문제 · {levelNames[difficulty]}</p>
      {isGrammar && stageIndex === 0 && <p className={styles.note}>{lesson.content_notice}</p>}
      <button className={styles.mainButton} onClick={startStage}>이 단계 시작하기 →</button>
    </section>}

    {phase === 'question' && <section className={styles.panel}>
      <span className={styles.badge}>{levelNames[difficulty]} · {stageNames[stageIndex]}</span>
      {hasStory && <details key={question.id} className={styles.story} open={isFirstReading}>
        <summary>{isGR ? 'Read the story' : '이야기 읽기'}</summary>
        <p>{story}</p>
      </details>}
      <h1 className={styles.task}>{task}</h1>

      {question.type === 'match' ? <div className={styles.match}>
        <p>{activeMatch === null ? '왼쪽 카드부터 하나 골라요.' : '오른쪽에서 짝을 골라요.'}</p>
        <div className={styles.matchColumns}>
          <div aria-label="뜻 카드">
            {question.matchLabels?.map((label, position) => <button key={label} type="button"
              disabled={checked} aria-pressed={activeMatch === position}
              onClick={() => setActiveMatch(position)}>
              {label}{selected[position] && <small>↔ {selected[position]}</small>}
            </button>)}
          </div>
          <div aria-label="연결할 카드">
            {question.options.map(option => <button key={option} type="button"
              disabled={checked || activeMatch === null} data-matched={selected.includes(option)}
              onClick={() => matchWord(option)}>
              {option}{selected.includes(option) ? ' ✓' : ''}
            </button>)}
          </div>
        </div>
      </div> : question.type === 'write' ? <div>
        {question.answerMode === 'short'
          ? <input aria-label="짧은 답안" type="text" maxLength={200} autoComplete="off"
            value={selected[0] || ''} disabled={checked} onChange={event => setSelected([event.target.value])}
            placeholder="답을 직접 입력하세요" />
          : <textarea aria-label="직접 쓴 답안" rows={3} maxLength={500} value={selected[0] || ''} disabled={checked}
            onChange={event => setSelected([event.target.value])} placeholder="답을 직접 써 보세요" />}
      </div> : question.type === 'arrange' ? <div>
        <p className={styles.note}>카드를 누르거나 끌어 순서대로 놓아요.</p>
        <div className={styles.tray} data-card-drop="tray" aria-label="선택한 카드" aria-live="polite"
          onDragOver={event => event.preventDefault()} onDrop={event => onCardDrop(event)}>
          {selected.length === 0 && <span>여기에 카드를 놓아요</span>}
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
        : <div className={styles.choices}>{visibleOptions.map(option =>
          <button key={option} aria-pressed={selected[0] === option} disabled={checked}
            className={selected[0] === option ? styles.picked : ''} onClick={() => setSelected([option])}>
            {option}</button>)}</div>}

      {checked && <div role="status" className={correct ? styles.success : styles.tryAgain}>
        <strong>{correct ? `✓ 정답! ${streak}문제 연속 성공` : '한 번 더 기억해요!'}</strong>
        <p className={styles.explanation}><b>정답</b>{'\n'}{answerText(question, question.answer)}</p>
        <p className={styles.explanation}><b>해설</b>{'\n'}{question.explanation}</p>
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
          <strong>{item.prompt.split('\n\n').at(-1)}</strong><p className={styles.explanation}><b>정답</b>{'\n'}{answerText(lesson.questions.find(q => q.id === item.questionId), item.expected)}</p>
          <p className={styles.explanation}><b>해설</b>{'\n'}{item.explanation}</p></div>)}</div>}
      <a className={styles.backLink} href={result.returnUrl}>내 학습 화면으로 돌아가기 →</a>
    </section>}
  </main>;
}
