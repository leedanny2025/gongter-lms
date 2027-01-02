'use client';

import { useEffect, useRef, useState, type DragEvent, type TouchEvent } from 'react';
import { Heart, Star, Volume2, VolumeX, X } from 'lucide-react';
import type { QuizLesson, QuizQuestion } from '@/lib/practice-bridge/quiz';
import type { TextbookDifficulty } from '@/lib/practice-bridge/textbook-settings';
import { stageAt, textbookStages } from '@/lib/practice-bridge/textbook-stages';
import { MAX_HEARTS, REFILL_HEARTS } from '@/lib/practice-bridge/game-progress';
import { gradeOf, levelOf, PASS_SCORE, starsOf, type QuizLevel } from '@/lib/practice-bridge/stars';
import PracticeMascot from './PracticeMascot';
import { answerToRead, isEnglish, playEffect, SOUND_KEY, speakEnglish, stopSpeech, unlockAudio } from './practice-audio';
import styles from './textbook-quiz-player.module.css';

type Answer = { questionId: string; selected: string[] };
type Review = { questionId: string; skill?: 'vocabulary' | 'structure' | 'story'; prompt: string; selected: string[]; expected: string[]; correct: boolean; explanation: string };
type Result = { score: number; correctCount: number; seconds: number; review: Review[]; returnUrl: string };
/** Extra practice outside the graded run: earning hearts back, or clearing mistakes at the end. */
type Detour = { kind: 'refill' | 'review'; queue: number[] };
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

export default function TextbookQuizPlayer({ studentId, ticket, level: levelId, practiceOnly = false }: { studentId: string; ticket: string; level?: QuizLevel; practiceOnly?: boolean }) {
  const [lesson, setLesson] = useState<QuizLesson | null>(null);
  const [phase, setPhase] = useState<'loading' | 'stage' | 'question' | 'hearts' | 'review' | 'result' | 'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [index, setIndex] = useState(0);
  const [difficulties, setDifficulties] = useState<TextbookDifficulty[]>(defaultDifficulties);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [selected, setSelected] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const [activeMatch, setActiveMatch] = useState<number | null>(null);
  const [streak, setStreak] = useState(0);
  const [bestStreak, setBestStreak] = useState(0);
  const [hearts, setHearts] = useState(MAX_HEARTS);
  const [missed, setMissed] = useState<number[]>([]);
  const [detour, setDetour] = useState<Detour | null>(null);
  const [leaving, setLeaving] = useState(false);
  // Only read after loading finishes, so the server and first client render agree.
  const [sound, setSound] = useState(() => typeof window === 'undefined' || localStorage.getItem(SOUND_KEY) !== 'off');
  const [voiceBlocked, setVoiceBlocked] = useState(false);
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

  const backUrl = `/student/${studentId}/practice${practiceOnly ? '/free' : ''}`;
  const activeIndex = detour ? detour.queue[0] : index;
  const question = lesson?.questions[activeIndex];
  const stageIndex = stageAt(activeIndex, lesson?.stageSizes);
  const stageCount = lesson?.stageSizes?.length ?? Math.ceil((lesson?.questions.length || 20) / 5);
  const difficulty = difficulties[stageIndex] || 'standard';
  const typedChallenge = difficulty === 'challenge' && question?.type === 'vocabulary' && !question.keepOptions;
  const taskParts = question?.prompt.split('\n\n') || [];
  const hasStory = taskParts.length >= 3;
  const task = hasStory ? taskParts.at(-1) : question?.prompt;
  // The first line is the instruction; what follows goes into the speech bubble.
  const [instruction = '', ...cueLines] = task?.split('\n') || [];
  const spoken = cueLines.length ? cueLines.find(isEnglish) : [instruction].find(isEnglish);
  const answerSpeech = question && question.type !== 'match' ? answerToRead(cueLines, question.answer) : undefined;
  const story = hasStory ? taskParts.slice(1, -1).join('\n\n') : '';
  const isFirstReading = hasStory && !lesson?.questions.slice(0, activeIndex)
    .some(previous => previous.prompt.split('\n\n').slice(1, -1).join('\n\n') === story);
  const correct = question ? correctAnswer(question, selected, typedChallenge) : false;
  const canCheck = question && (question.type === 'write' || typedChallenge
    ? Boolean(selected[0]?.trim())
    : question.type === 'match'
      ? question.matchLabels?.every((_, position) => Boolean(selected[position]))
      : selected.length === (question.type === 'arrange' ? question.options.length : 1));
  const visibleOptions = question?.options || [];

  // Read each new question aloud, after anything the last tap started.
  useEffect(() => {
    if (phase === 'question' && sound && spoken) speakEnglish(spoken, setVoiceBlocked, { queue: true });
  }, [phase, activeIndex, detour, sound, spoken]);
  useEffect(() => stopSpeech, []);

  function say(text: string) {
    if (sound && isEnglish(text)) speakEnglish(text, setVoiceBlocked);
  }

  function choose(option: string) {
    setSelected([option]);
    say(option);
  }

  function startStage() {
    if (sound) void unlockAudio();
    // Speaking inside this tap is also what lets phones read the questions later.
    say("Let's go!");
    setPhase('question');
  }

  function matchWord(word: string) {
    if (activeMatch === null || checked || !question?.matchLabels) return;
    say(word);
    const pairs = question.matchLabels.map((_, position) =>
      position === activeMatch ? word : selected[position] === word ? '' : selected[position] || '');
    setSelected(pairs);
    const open = pairs.indexOf('');
    setActiveMatch(open < 0 ? null : open);
  }

  function placeCard(part: string, position?: number) {
    if (!question || checked || !question.options.includes(part)) return;
    if (!selected.includes(part)) say(part);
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
    if (sound) {
      playEffect(correct ? 'correct' : 'wrong');
      if (answerSpeech) speakEnglish(answerSpeech, setVoiceBlocked, { delay: 450 });
    }
    const run = correct ? streak + 1 : 0;
    setStreak(run);
    setBestStreak(current => Math.max(current, run));
    if (detour) return;
    if (!correct) {
      setHearts(current => Math.max(0, current - 1));
      setMissed(current => [...current, index]);
    }
  }

  function clearAnswer() {
    stopSpeech();
    setSelected([]);
    setChecked(false);
    setActiveMatch(null);
  }

  function continueDetour({ kind, queue }: Detour) {
    clearAnswer();
    if (!correct) {
      setDetour({ kind, queue: [...queue.slice(1), queue[0]] });
      return;
    }
    if (kind === 'review' && queue.length > 1) {
      setDetour({ kind, queue: queue.slice(1) });
      return;
    }
    setDetour(null);
    if (kind === 'review') { finish(); return; }
    setHearts(REFILL_HEARTS);
    setPhase(stageAt(index, lesson?.stageSizes) !== stageAt(index - 1, lesson?.stageSizes) ? 'stage' : 'question');
  }

  function finish() {
    if (sound) playEffect('finish');
    setPhase('result');
  }

  async function next() {
    if (!lesson || !question || !checked || saving) return;
    if (detour) { continueDetour(detour); return; }
    const nextAnswers = [...answers, { questionId: question.id, selected }];
    if (nextAnswers.length < lesson.questions.length) {
      setAnswers(nextAnswers);
      clearAnswer();
      setIndex(nextAnswers.length);
      if (hearts === 0) setPhase('hearts');
      else if (stageAt(nextAnswers.length, lesson.stageSizes) !== stageIndex) setPhase('stage');
      return;
    }
    // Save the first answers before the mistake review, so leaving early never loses the result.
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
      setResult({ score: data.record.score, correctCount: data.record.quizCorrectCount, seconds: data.record.quizDurationSeconds || 0,
        review: data.record.quizReview || [], returnUrl: practiceOnly ? backUrl : data.returnUrl || backUrl });
      if (missed.length) setPhase('review');
      else finish();
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : '결과를 저장하지 못했어요.');
    } finally { setSaving(false); }
  }

  function startDetour(kind: Detour['kind']) {
    clearAnswer();
    setStreak(0);
    setDetour({ kind, queue: kind === 'review' ? missed : missed.slice(-1) });
    setPhase('question');
  }

  function toggleSound() {
    localStorage.setItem(SOUND_KEY, sound ? 'off' : 'on');
    setSound(!sound);
    // Hearing it right away confirms that sound works on this phone.
    if (sound) stopSpeech();
    else playEffect('correct');
  }

  // Enter checks and continues; number keys pick a choice.
  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape' && leaving) { setLeaving(false); return; }
      if (event.repeat || event.isComposing || leaving || phase !== 'question' || !question) return;
      const target = event.target as HTMLElement;
      if (event.key === 'Enter') {
        if (target.closest('a, summary, [data-tool]') || (!checked && !canCheck)) return;
        event.preventDefault();
        if (checked) void next();
        else check();
      } else if (/^[1-9]$/.test(event.key) && !checked && question.type === 'vocabulary' && !typedChallenge && !target.closest('input, textarea')) {
        const option = question.options[Number(event.key) - 1];
        if (option) choose(option);
      }
    }
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  if (phase === 'loading' || phase === 'error') return <main className={styles.shell}>
    <div className={styles.center}><PracticeMascot size={130} mood={phase === 'error' ? 'sad' : 'happy'} />
      <p role="status">{phase === 'loading' ? '문제를 준비하고 있어요…' : loadError}</p></div>
    {phase === 'error' && <footer className={styles.footer}><a className={styles.mainButton} href={backUrl}>학습 길로 돌아가기</a></footer>}
  </main>;
  if (!lesson || !question) return null;

  const isGR = lesson.course_id.startsWith('GR');
  const isGrammar = /^(Basic|Intermediate|Advanced) /.test(lesson.course_id);
  const stageNames = lesson.stageNames ?? (lesson.stageSizes ? textbookStages.map(stage => stage.name) : isGrammar ? ['단어 짝 찾기', '문장 만들기', '표현 복습', '영어로 쓰기'] : isGR ? ['영어로 뜻 찾기', '이야기 속 문장', '사건의 단서 찾기', '내가 쓰는 한 문장']
    : ['단어 짝 찾기', '문장 만들기', '문장과 이야기', '영어 한 문장 쓰기']);
  const level = levelOf({ quizLevel: levelId });
  const skillSummary = result?.review.reduce((summary, item) => {
    if (item.skill) {
      summary[item.skill].total++;
      if (item.correct) summary[item.skill].correct++;
    }
    return summary;
  }, { vocabulary: { correct: 0, total: 0 }, structure: { correct: 0, total: 0 }, story: { correct: 0, total: 0 } });
  const total = lesson.questions.length;
  const percent = result ? 100 : (index + (checked && !detour ? 1 : 0)) / total * 100;
  const grade = result ? gradeOf(result.score) : undefined;
  const stars = grade?.stars ?? 0;
  const earned = result ? starsOf({ score: result.score, quizLevel: levelId }) : 0;
  const passCount = Math.ceil(total * PASS_SCORE / 100);
  const praise = streak >= 10 ? '대단해요!' : streak >= 5 ? '멋져요!' : streak >= 3 ? '잘하고 있어요!' : '정답이에요!';
  return <main className={styles.shell}>
    <header className={styles.top}>
      <button type="button" data-tool aria-label="퀴즈 나가기" onClick={() => setLeaving(true)}><X size={28} strokeWidth={3} /></button>
      <div className={styles.track} role="progressbar" aria-label="진행도" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
        <div style={{ width: `${percent}%` }} /></div>
      <button type="button" data-tool aria-label={sound ? '소리 끄기' : '소리 켜기'} onClick={toggleSound}>
        {sound ? <Volume2 size={24} /> : <VolumeX size={24} />}</button>
      <strong className={styles.hearts} aria-label={`하트 ${hearts}개`}><Heart key={hearts} size={26} fill="currentColor" aria-hidden />{hearts}</strong>
    </header>

    {phase === 'stage' && <>
      <section className={styles.center}>
        <PracticeMascot size={150} mood={stageIndex ? 'cheer' : 'happy'} />
        <span className={styles.badge}>{stageIndex + 1} / {stageCount} 단계</span>
        <h1>{stageNames[stageIndex] || '마지막 도전'}</h1>
        <p>{lesson.stageSizes?.[stageIndex] ?? 5}문제 · {level.icon} {level.name}</p>
        {stageIndex === 0 && <p><b>{PASS_SCORE}점부터 통과 · 별 최대 {3 * level.times}개</b></p>}
        <p className={styles.note}>{lesson.course_id} · {lesson.lesson_id}{(isGrammar || lesson.stageNames) && stageIndex === 0 && <><br />{lesson.content_notice}</>}</p>
        {practiceOnly && stageIndex === 0 && <p className={styles.note}>연습 버전이에요. 결과는 연습 기록에 남아요.</p>}
      </section>
      <footer className={styles.footer}><button className={styles.mainButton} onClick={startStage}>{stageIndex ? '계속하기' : '시작하기'}</button></footer>
    </>}

    {phase === 'hearts' && <>
      <section className={styles.center}>
        <PracticeMascot size={150} mood="sad" />
        <h1>하트를 다 썼어요</h1>
        <p>방금 틀린 문제를 다시 맞히면<br />하트 {REFILL_HEARTS}개를 채우고 이어서 풀 수 있어요.</p>
      </section>
      <footer className={styles.footer}><button className={styles.mainButton} onClick={() => startDetour('refill')}>하트 채우기</button></footer>
    </>}

    {phase === 'review' && <>
      <section className={styles.center}>
        <PracticeMascot size={150} />
        <h1>틀린 문제를 다시 풀어 봐요</h1>
        <p>{missed.length}문제만 다시 맞히면 끝나요.<br />점수는 이미 저장됐어요.</p>
      </section>
      <footer className={styles.footer}><button className={styles.mainButton} onClick={() => startDetour('review')}>복습 시작하기</button></footer>
    </>}

    {phase === 'question' && <>
      <section className={styles.content} key={`${activeIndex}-${detour?.kind ?? 'main'}`}>
      <span className={styles.badge}>{detour ? detour.kind === 'refill' ? '하트 채우기' : `틀린 문제 복습 · ${detour.queue.length}개 남음` : `${stageNames[stageIndex]} · ${index + 1}/${total}`}</span>
      {voiceBlocked && sound && <p role="status" className={styles.note}>이 화면에서는 영어 발음이 나오지 않아요. Safari나 Chrome에서 열어 보세요.</p>}
      <h1 className={styles.task}>{instruction}</h1>
      {hasStory && <details key={question.id} className={styles.story} open={isFirstReading || Boolean(detour)}>
        <summary>{isGR ? 'Read the story' : '이야기 읽기'}</summary>
        <p>{story}</p>
      </details>}
      {(cueLines.length > 0 || spoken) && <div className={styles.cue}>
        <PracticeMascot size={92} mood={checked ? correct ? 'cheer' : 'sad' : 'happy'} />
        <div className={styles.bubble}>
          {spoken && <button type="button" data-tool aria-label="영어 듣기" onClick={() => speakEnglish(spoken, setVoiceBlocked)}><Volume2 size={22} /></button>}
          <p>{cueLines.join('\n') || '소리로 들어 보세요'}</p>
        </div>
      </div>}

      {question.type === 'match' ? <div className={styles.match}>
        <p>{activeMatch !== null ? '오른쪽에서 짝을 골라요.' : canCheck ? '모두 연결했어요. 바꾸려면 왼쪽 카드를 눌러요.' : '왼쪽 카드부터 하나 골라요.'}</p>
        <div className={styles.matchColumns}>
          <div aria-label="뜻 카드">
            {question.matchLabels?.map((label, position) => <button key={label} type="button"
              disabled={checked} aria-pressed={activeMatch === position}
              onClick={() => { setActiveMatch(position); say(label); }}>
              {label}{selected[position] && <small>↔ {selected[position]}</small>}
            </button>)}
          </div>
          <div aria-label="연결할 카드">
            {question.options.map(option => <button key={option} type="button"
              disabled={checked || activeMatch === null} data-matched={selected.includes(option)}
              data-result={checked ? question.answer.indexOf(option) === selected.indexOf(option) ? 'right' : 'wrong' : undefined}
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
        : <div className={styles.choices}>{visibleOptions.map((option, position) =>
          <button key={option} aria-pressed={selected[0] === option} disabled={checked}
            data-result={checked && selected[0] === option ? correct ? 'right' : 'wrong' : undefined}
            className={selected[0] === option ? styles.picked : ''} onClick={() => choose(option)}>
            <span aria-hidden="true">{position + 1}</span>{option}</button>)}</div>}
      </section>
      <footer className={`${styles.footer} ${checked ? correct ? styles.success : styles.tryAgain : ''}`}>
        <div>
          {checked && <div role="status" className={styles.feedback}>
            <strong>{correct ? praise : '아쉬워요!'}{correct && streak >= 3 && <span>{streak}문제 연속 정답</span>}</strong>
            {!correct && <p><b>정답</b> {answerText(question, question.answer)}</p>}
            <p>{question.explanation}</p>
            {answerSpeech && <button type="button" data-tool className={styles.listen} onClick={() => speakEnglish(answerSpeech, setVoiceBlocked)}><Volume2 size={18} /> 정답 듣기</button>}
          </div>}
          {saveError && <p role="alert" className={styles.error}>{saveError}</p>}
          <button className={styles.mainButton} disabled={checked ? saving : !canCheck} onClick={checked ? next : check}>
            {checked ? saving ? '저장 중…' : saveError ? '다시 저장하기' : '계속하기' : '확인'}
          </button>
        </div>
      </footer>
    </>}

    {phase === 'result' && result && <>
      <section className={styles.content}>
        <div className={styles.confetti} aria-hidden="true">{Array.from({ length: 14 }, (_, piece) => <i key={piece} />)}</div>
        <div className={styles.finish}>
          <PracticeMascot size={150} mood="cheer" />
          <div className={styles.stars} role="img" aria-label={grade ? `등급 ${grade.name}` : '아직 통과 전'}>{[1, 2, 3].map(star =>
            <Star key={star} size={star === 2 ? 58 : 46} color={star <= stars ? '#e5a800' : '#cbd5e1'} fill={star <= stars ? '#ffc800' : '#e5e9ed'} />)}</div>
          <h1>{result.score === 100 ? '완벽해요!' : grade ? '통과했어요!' : '조금만 더 하면 통과!'}</h1>
        </div>
        <div className={styles.tiles}>
          <div><span>받은 별</span><strong><Star size={20} fill="currentColor" aria-hidden />{earned}</strong></div>
          <div><span>내 점수</span><strong>{result.score}점</strong></div>
          <div><span>등급</span><strong>{grade?.name ?? '도전 중'}</strong></div>
        </div>
        <p className={styles.starSum}>{grade ? `${grade.name} 별 ${grade.stars}개 × ${level.name} ${level.times}배 = 별 ${earned}개` : `${passCount}문제를 맞히면 통과예요. 다시 도전해 봐요!`}</p>
        <p className={styles.saved}>{total}문제 중 {result.correctCount}문제 정답 · 최고 {bestStreak}문제 연속 정답 · {Math.floor(result.seconds / 60)}분 {result.seconds % 60}초<br />{practiceOnly ? '결과가 연습 기록에 저장됐어요.' : '결과가 공터 LMS에 저장됐어요.'}</p>
        {skillSummary && <div className={styles.skillSummary}>
          {([['vocabulary', '어휘'], ['structure', '문장 구조'], ['story', '이야기 이해']] as const)
            .filter(([skill]) => skillSummary[skill].total > 0).map(([skill, name]) => <div key={skill}>
              <strong>{name}</strong><span>{skillSummary[skill].correct} / {skillSummary[skill].total}</span>
            </div>)}
        </div>}
        {result.review.some(item => !item.correct) && <details className={styles.review}><summary>처음에 틀린 문제 보기</summary>
          {result.review.filter(item => !item.correct).map(item => <div key={item.questionId}>
            <strong>{item.prompt.split('\n\n').at(-1)}</strong><p className={styles.explanation}><b>정답</b>{'\n'}{answerText(lesson.questions.find(q => q.id === item.questionId), item.expected)}</p>
            <p className={styles.explanation}><b>해설</b>{'\n'}{item.explanation}</p></div>)}</details>}
      </section>
      <footer className={styles.footer}><a className={styles.mainButton} href={result.returnUrl}>학습 길로 돌아가기</a></footer>
    </>}

    {leaving && <div className={styles.overlay} onClick={() => setLeaving(false)}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="leave-title" onClick={event => event.stopPropagation()}>
        <PracticeMascot size={110} mood={result ? 'happy' : 'sad'} />
        <h2 id="leave-title">{result ? '학습 길로 돌아갈까요?' : '지금 나가면 푼 문제가 사라져요'}</h2>
        <p>{result ? '점수는 이미 저장됐어요.' : `${total}문제를 모두 풀어야 ${practiceOnly ? '연습 기록이' : '점수와 별이'} 저장돼요.`}</p>
        <button type="button" autoFocus className={styles.mainButton} onClick={() => setLeaving(false)}>계속 풀기</button>
        <a href={backUrl}>나가기</a>
      </div>
    </div>}
  </main>;
}
