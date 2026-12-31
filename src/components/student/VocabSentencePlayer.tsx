'use client';

import Link from 'next/link';
import { Fragment, useEffect, useRef, useState } from 'react';
import { Volume2, X } from 'lucide-react';
import { checkTyped, checkWriting, fillGap, isCorrect, joinChunks, lessonSteps, orderSentence, shuffle, shuffleChunks, writeId } from '@/lib/vocab-sentences/logic';
import type { VocabSubmission } from '@/lib/vocab-sentences/record';
import type { VocabPart } from '@/lib/vocab-sentences/lessons';
import type { ChoiceTask, OrderTask, Step, TypeTask, WordLesson } from '@/lib/vocab-sentences/types';
import PracticeMascot from './PracticeMascot';
import { playEffect, SOUND_KEY, speakEnglish, stopSpeech } from './practice-audio';
import base from './textbook-quiz-player.module.css';
import styles from './vocab-sentence-player.module.css';

type Screen =
  | { id: string; word: number; label: string; kind: 'meet' }
  | { id: string; word: number; label: string; kind: 'write'; prompt: number }
  | { id: string; word: number; label: string; kind: 'task'; step: Step; again: boolean; retry: boolean };

function buildScreens(lessons: WordLesson[]): Screen[] {
  return lessons.flatMap((lesson, word): Screen[] => {
    return [
      { id: `${lesson.word}-meet`, word, label: '① 상황 속에서 만나기', kind: 'meet' },
      ...lessonSteps(lesson).map((item): Screen => ({ ...item, word, kind: 'task', again: false, retry: false })),
      ...lesson.write.map((_, prompt): Screen => ({ id: writeId(lesson, prompt), word, label: `⑦ 내 문장 쓰기 ${prompt + 1}/${lesson.write.length}`, kind: 'write', prompt })),
    ];
  });
}

function Listen({ text }: { text: string }) {
  return <button type="button" className={styles.listen} aria-label={`듣기: ${text}`} onClick={() => speakEnglish(text, () => {})}>
    <Volume2 size={20} aria-hidden /></button>;
}

function answerSound(correct: boolean) {
  if (localStorage.getItem(SOUND_KEY) !== 'off') playEffect(correct ? 'correct' : 'wrong');
}

type Checked = { correct: boolean; answer?: string; sentence?: string; notes: string[] };

/** 확인 버튼과 해설. 확인하기 전에는 result가 없다. */
function AnswerFooter({ result, disabled, onCheck, onNext }: { result?: Checked; disabled: boolean; onCheck: () => void; onNext: () => void }) {
  return <footer className={`${base.footer} ${result ? result.correct ? base.success : base.tryAgain : ''}`}><div>
    {result && <div role="status" className={base.feedback}>
      <strong>{result.correct ? '자연스러워요!' : '조금 아쉬워요!'}</strong>
      {result.answer && <p><b>정답</b> {result.answer}</p>}
      {result.sentence && <p className={styles.answer}><b lang="en">{result.sentence}</b> <Listen text={result.sentence} /></p>}
      {result.notes.map(note => <p key={note}>💡 {note}</p>)}
    </div>}
    <button type="button" className={base.mainButton} disabled={disabled} onClick={result ? onNext : onCheck}>{result ? '계속하기' : '확인'}</button>
  </div></footer>;
}

function GapLine({ gap, value }: { gap: string; value?: string }) {
  const [before, after] = gap.split('___');
  return <p className={styles.line} lang="en"><b>{before}<span className={styles.blank}>{value || '______'}</span>{after}</b></p>;
}

type TaskProps<T> = { task: T; label: string; seed: string; onDone: (answer: string) => void };

function ChoiceView({ task, label, seed, onDone }: TaskProps<ChoiceTask>) {
  const [picked, setPicked] = useState<string | null>(null);
  const [checked, setChecked] = useState(false);
  const options = shuffle(task.options, seed, option => option.text);
  const answer = task.options.find(option => option.ok)!;
  const chosen = task.options.find(option => option.text === picked);
  const correct = Boolean(chosen?.ok);
  const english = /[A-Za-z]/.test(answer.text);
  const sentence = task.gap ? fillGap(task.gap, answer.text) : english ? answer.text : task.line;
  return <>
    <section className={base.content}>
      <span className={base.badge}>{label}</span>
      <h1 className={base.task}>{task.ask}</h1>
      <p className={styles.scene}>{task.scene}</p>
      {task.line && <p className={styles.line}><b lang="en">{task.line}</b> <Listen text={task.line} /></p>}
      {task.gap && <GapLine gap={task.gap} value={chosen?.text} />}
      <div className={base.choices}>{options.map((option, position) =>
        <button key={option.text} type="button" disabled={checked} aria-pressed={picked === option.text}
          data-result={!checked ? undefined : option.ok ? 'right' : picked === option.text ? 'wrong' : undefined}
          className={picked === option.text ? base.picked : ''} onClick={() => setPicked(option.text)}>
          <span aria-hidden="true">{position + 1}</span>{option.text}</button>)}</div>
    </section>
    <AnswerFooter disabled={!picked} onCheck={() => { setChecked(true); answerSound(correct); }} onNext={() => onDone(picked!)}
      result={checked ? { correct, answer: correct || english ? undefined : answer.text, sentence, notes: correct ? [answer.note] : [chosen!.note, answer.note] } : undefined} />
  </>;
}

function OrderView({ task, label, seed, onDone }: TaskProps<OrderTask>) {
  const [placed, setPlaced] = useState<string[]>([]);
  const [checked, setChecked] = useState(false);
  const cards = shuffleChunks(task, seed);
  const full = placed.length === task.chunks.length;
  const correct = isCorrect(task, joinChunks(placed));
  return <>
    <section className={base.content}>
      <span className={base.badge}>{label}</span>
      <h1 className={base.task}>{task.korean}</h1>
      <p className={base.note}>카드를 순서대로 눌러 문장을 만들어요. 놓은 카드를 누르면 빠져요.{task.extra && ' 필요 없는 카드가 1장 있어요.'}</p>
      <div className={base.tray} aria-label="만든 문장" aria-live="polite">
        {placed.length === 0 && <span>여기에 문장이 만들어져요</span>}
        {placed.map(chunk => <button key={chunk} type="button" lang="en" disabled={checked}
          onClick={() => setPlaced(current => current.filter(item => item !== chunk))}>{chunk}</button>)}
      </div>
      <div className={base.cards}>{cards.map(chunk => <button key={chunk} type="button" lang="en"
        className={full && !placed.includes(chunk) ? styles.unused : ''} disabled={checked || full || placed.includes(chunk)}
        onClick={() => setPlaced(current => [...current, chunk])}>{chunk}</button>)}</div>
    </section>
    <AnswerFooter disabled={!full} onCheck={() => { setChecked(true); answerSound(correct); }} onNext={() => onDone(joinChunks(placed))}
      result={checked ? { correct, sentence: orderSentence(task.chunks), notes: [task.note] } : undefined} />
  </>;
}

function TypeView({ task, label, onDone }: Omit<TaskProps<TypeTask>, 'seed'>) {
  const [text, setText] = useState('');
  const [checked, setChecked] = useState(false);
  const correct = checkTyped(text, task);
  const check = () => { setChecked(true); answerSound(correct); };
  return <>
    <section className={base.content}>
      <span className={base.badge}>{label}</span>
      <h1 className={base.task}>{task.korean}</h1>
      <GapLine gap={task.gap} />
      <p className={styles.hint}>빈칸에 들어갈 표현 · <span className={styles.letters} lang="en">{task.hint}</span></p>
      <form onSubmit={event => { event.preventDefault(); if (checked) onDone(text); else if (text.trim()) check(); }}>
        <input aria-label="빈칸에 들어갈 표현" type="text" lang="en" maxLength={100} autoComplete="off" autoCapitalize="off" autoCorrect="off"
          spellCheck={false} value={text} readOnly={checked} placeholder="영어로 써 보세요" onChange={event => setText(event.target.value)} />
      </form>
    </section>
    <AnswerFooter disabled={!text.trim()} onCheck={check} onNext={() => onDone(text)}
      result={checked ? { correct, sentence: fillGap(task.gap, task.answers[0]), notes: [task.note] } : undefined} />
  </>;
}

function MeetView({ lesson, label, onDone }: { lesson: WordLesson; label: string; onDone: () => void }) {
  return <><section className={base.content}>
    <span className={base.badge}>{label}</span>
    <div className={styles.word}><span aria-hidden="true">{lesson.emoji}</span>
      <h1 lang="en">{lesson.word}</h1><Listen text={lesson.word} /><p>{lesson.meaning}</p></div>
    <p className={styles.scene}>{lesson.meet.scene}</p>
    <div className={styles.dialog}>{lesson.meet.dialog.map((turn, index) =>
      <div key={turn.english} className={index % 2 ? styles.right : styles.left}>
        <small>{turn.who}</small>
        <p><b lang="en">{turn.english}</b> <Listen text={turn.english} /></p>
        <span>{turn.korean}</span>
      </div>)}</div>
    <h2 className={styles.subtitle}>함께 알아 둘 표현</h2>
    <ul className={styles.phrases}>{lesson.meet.phrases.map(phrase => <li key={phrase.english}>
      <Listen text={phrase.example || phrase.english.replace(' / ', ' ')} />
      <div><b lang="en">{phrase.english}</b> <span>{phrase.korean}</span>
        {phrase.example && <p><span lang="en">{phrase.example}</span> <small>{phrase.exampleKorean}</small></p>}</div></li>)}</ul>
    </section>
    <footer className={base.footer}><button type="button" className={base.mainButton} onClick={onDone}>문제 풀어 보기</button></footer>
  </>;
}

function WriteView({ lesson, label, prompt, onDone }: { lesson: WordLesson; label: string; prompt: WordLesson['write'][number]; onDone: (sentence: string) => void }) {
  const [text, setText] = useState('');
  const [tips, setTips] = useState<string[] | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const check = () => {
    const result = checkWriting(text, lesson.forms);
    setTips(result.tips);
    if (result.tips.length === 0) setSubmitted(true);
  };
  return <><section className={base.content}>
    <span className={base.badge}>{label}</span>
    <p className={styles.scene}>{lesson.emoji} {prompt.scene}</p>
    <h1 className={base.task}>내 문장을 써 보세요.</h1>
    <p>꼭 넣을 단어: <b lang="en">{lesson.word}</b></p>
    <p className={styles.hint}>{prompt.hint}</p>
    <textarea aria-label="내가 쓴 문장" lang="en" rows={3} maxLength={200} autoCapitalize="off" autoCorrect="off" spellCheck={false}
      value={text} disabled={submitted} placeholder="영어로 써 보세요"
      onChange={event => { setText(event.target.value); setTips(null); }} />
    {tips && tips.length > 0 && !submitted && <div role="status" className={styles.tips}>
      <strong>한 번 더 살펴봐요</strong>{tips.map(tip => <p key={tip}>💡 {tip}</p>)}</div>}
    {submitted && <div role="status" className={styles.done}>
      <strong>내 문장을 완성했어요!</strong>
      <p className={styles.answer}><b lang="en">{text.trim()}</b> <Listen text={text.trim()} /></p>
      <p>이렇게 말할 수도 있어요. 내 문장과 비교해 보세요.</p>
      <ul className={styles.phrases}>{prompt.models.map(model => <li key={model}><Listen text={model} /><b lang="en">{model}</b></li>)}</ul>
    </div>}
    </section>
    <footer className={base.footer}><div>
      <button type="button" className={base.mainButton} disabled={!text.trim()}
        onClick={() => submitted ? onDone(text.trim()) : check()}>{submitted ? '계속하기' : '확인'}</button>
      {!submitted && tips && tips.length > 0 && <button type="button" className={styles.textButton}
        onClick={() => setSubmitted(true)}>이대로 두고 모범 문장 보기</button>}
    </div></footer>
  </>;
}

function emptySubmission(studentId: string, part: VocabPart, start = false): VocabSubmission {
  return { id: start ? crypto.randomUUID() : '', studentId, part, startedAt: start ? new Date().toISOString() : '', answers: {}, sentences: {} };
}

export default function VocabSentencePlayer({ studentId, part, lessons, title, backUrl, nextUrl }: { studentId: string; part: VocabPart; lessons: WordLesson[]; title: string; backUrl: string; nextUrl?: string }) {
  const [initial] = useState(() => buildScreens(lessons));
  const [queue, setQueue] = useState(initial);
  const [index, setIndex] = useState(0);
  const [saving, setSaving] = useState<'saving' | 'saved' | 'failed'>('saving');
  const [saveError, setSaveError] = useState('');
  // 화면에 보이지 않다가 마지막에 한 번 보내는 값이라 state가 아니다. id가 같으면 다시 보내도 한 번만 저장된다.
  const submission = useRef(emptySubmission(studentId, part));
  const [written, setWritten] = useState<{ id: string; sentence: string }[]>([]);
  const [firstTry, setFirstTry] = useState(0);
  useEffect(() => { submission.current = emptySubmission(studentId, part, true); }, [studentId, part]);
  useEffect(() => stopSpeech, []);

  const screen = queue[index];
  const taskCount = initial.filter(item => item.kind === 'task').length;

  function advance(more = false) {
    stopSpeech();
    setIndex(index + 1);
    if (index + 1 === queue.length && !more) void save(submission.current);
  }

  function answer(value: string) {
    if (screen.kind !== 'task') return;
    const correct = isCorrect(screen.again ? screen.step.again : screen.step.task, value);
    if (!screen.retry) {
      submission.current.answers[screen.id] = value;
      if (correct) setFirstTry(count => count + 1);
    }
    if (!correct) setQueue(current => [...current, { ...screen, again: !screen.again, retry: true }]);
    advance(!correct);
  }

  function write(sentence: string) {
    submission.current.sentences[screen.id] = sentence;
    setWritten(current => [...current, { id: screen.id, sentence }]);
    advance();
  }

  async function save(value: VocabSubmission) {
    setSaving('saving');
    try {
      const response = await fetch('/api/vocab-records', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(value) });
      const data = await response.json();
      if (!response.ok) throw new Error(response.status === 401
        ? '로그인 시간이 지났어요. 새 창에서 학생으로 로그인한 뒤 다시 저장하기를 눌러 주세요.' : data.error);
      setSaving('saved');
    } catch (cause) {
      setSaveError(cause instanceof TypeError || cause instanceof SyntaxError ? '인터넷 연결을 확인하고 다시 눌러 주세요.' : (cause as Error).message);
      setSaving('failed');
    }
  }

  function restart() {
    submission.current = emptySubmission(studentId, part, true);
    setQueue(initial); setIndex(0); setFirstTry(0); setWritten([]);
  }

  if (!screen) return <main className={base.shell}>
    <header className={base.top}><strong>{title}</strong></header>
    <section className={base.content}>
      <div className={base.finish}><PracticeMascot size={130} mood="cheer" /><h1>문장으로 말할 수 있어요!</h1></div>
      <p className={styles.scene}>문제 {taskCount}개 중 <b>{firstTry}개</b>를 처음에 바로 맞혔어요.{firstTry < taskCount && ' 나머지는 다시 풀어서 모두 해결했어요.'}</p>
      <h2 className={styles.subtitle}>내가 쓴 문장</h2>
      <ul className={styles.phrases}>{written.map(item => <li key={item.id}><Listen text={item.sentence} /><b lang="en">{item.sentence}</b></li>)}</ul>
      <p role="status" className={saving === 'failed' ? base.error : base.note}>
        {saving === 'saved' ? '기록이 저장됐어요. 연습 퀴즈 화면에서 다시 볼 수 있어요.' : saving === 'failed' ? `아직 저장되지 않았어요. ${saveError}` : '기록을 저장하는 중…'}</p>
    </section>
    <footer className={base.footer}><div>
      {saving === 'saved' ? <Link className={base.mainButton} href={nextUrl || backUrl}>{nextUrl ? '다음 단어 배우기' : '연습 퀴즈로 돌아가기'}</Link>
        : <button type="button" className={base.mainButton} disabled={saving === 'saving'} onClick={() => save(submission.current)}>
          {saving === 'saving' ? '저장 중…' : '다시 저장하기'}</button>}
      <button type="button" className={styles.textButton} disabled={saving === 'saving'} onClick={restart}>처음부터 다시 하기</button>
    </div></footer>
  </main>;

  const lesson = lessons[screen.word];
  const label = `${screen.kind === 'task' && screen.retry ? '🔁 다른 상황에서 다시 · ' : ''}${lesson.word} · ${screen.label}`;
  const percent = index / queue.length * 100;
  return <main className={base.shell}>
    <header className={base.top}>
      <Link className={styles.close} href={backUrl} aria-label="어휘 학습 나가기"><X size={28} strokeWidth={3} aria-hidden /></Link>
      <div className={base.track} role="progressbar" aria-label="진행도" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(percent)}>
        <div style={{ width: `${percent}%` }} /></div>
      <strong>{index + 1} / {queue.length}</strong>
    </header>
    <Fragment key={index}>
      {screen.kind === 'meet' && <MeetView lesson={lesson} label={label} onDone={() => advance()} />}
      {screen.kind === 'write' && <WriteView lesson={lesson} label={label} prompt={lesson.write[screen.prompt]} onDone={write} />}
      {screen.kind === 'task' && (() => {
        const task = screen.again ? screen.step.again : screen.step.task;
        const props = { label, seed: screen.id + index, onDone: answer };
        return task.kind === 'choice' ? <ChoiceView task={task} {...props} />
          : task.kind === 'order' ? <OrderView task={task} {...props} />
            : <TypeView task={task} label={label} onDone={answer} />;
      })()}
    </Fragment>
  </main>;
}
