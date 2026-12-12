import { createHash } from 'node:crypto';
import bank from '@/lib/textbook-quiz-bank.json';
import type { QuizLesson, QuizQuestion } from './quiz';
import { gk003FollowupQuestions } from './gk003-volumes';
import { gr104Vol1Questions } from './gr104-vol1';
import { grWorkbookReading } from './gr-workbook-reading';
import { textbookCourseName } from './textbook-labels';
import { workbookActivities, workbookTimes, workbookTopic } from './workbook-lessons';
import {
  buildTextbookExtras, feedback, formatSourcePrompt, grammarEditor, mix, sentenceWords,
  sourceSkill, storyLines, translationCue, withPassage, type SourceQuestion,
} from './textbook-extra';
import { DEFAULT_TEXTBOOK_DIFFICULTIES, type TextbookDifficulty } from './textbook-settings';

const questions: SourceQuestion[] = [...bank, ...gk003FollowupQuestions(), ...gr104Vol1Questions(), ...grWorkbookReading()];
const byLesson = new Map<string, SourceQuestion[]>();
for (const item of questions) {
  const key = `${item.courseId}:${item.textbookTime}`;
  byLesson.set(key, [...(byLesson.get(key) || []), item]);
}

const workbookCoverage = workbookTimes();

export function textbookQuizCoverage() {
  const coverage: Record<string, number[]> = { ...workbookCoverage };
  for (const key of byLesson.keys()) {
    const [courseId, time] = key.split(':');
    (coverage[courseId] ||= []).push(Number(time));
  }
  for (const times of Object.values(coverage)) times.sort((a, b) => a - b);
  return coverage;
}

export function buildTextbookLesson(courseId: string, textbookTime: number,
  stageDifficulties: TextbookDifficulty[] = DEFAULT_TEXTBOOK_DIFFICULTIES): QuizLesson | null {
  if (!Number.isInteger(textbookTime) || textbookTime < 1 || textbookTime > 36) return null;
  if (workbookCoverage[courseId]?.includes(textbookTime)) {
    const questions = workbookActivities(courseId, textbookTime, stageDifficulties);
    const time = String(textbookTime).padStart(2, '0');
    const name = textbookCourseName(courseId);
    const topic = workbookTopic(courseId, textbookTime);
    const version = 'practice-' + createHash('sha256').update(JSON.stringify({ courseId, textbookTime, stageDifficulties, questions })).digest('hex').slice(0, 20);
    return { course_id: name, lesson_id: '교재 TIME ' + time, title: name + ' · TIME ' + time, version,
      stageDifficulties: [...stageDifficulties], content_notice: topic ? '교재 학습 주제 · ' + topic : '교재 어휘와 문장 복습',
      vocabulary: [], sentences: [], questions, audioFiles: {} };
  }
  if (!/^(GK|GR)\d{3}$/.test(courseId)) return null;
  const source = byLesson.get(`${courseId}:${textbookTime}`) || [];
  if (source.length !== 15) return null;
  const isGR = courseId.startsWith('GR');
  const writing = source.filter(item => item.kind === '활용영작');
  const card = writing.find(item => sentenceWords(item.answer).length);
  if (!card) return null;
  const storyOrder = isGR ? source.find(item => item.prompt.startsWith('🔎 Story order')) : undefined;
  const storyCards = storyLines(storyOrder?.passage || '');
  const storyCardIndex = Math.max(0, Math.min(storyCards.indexOf(storyOrder?.answer || '') - 1, storyCards.length - 3));
  const storyEvents = storyCards.slice(storyCardIndex, storyCardIndex + 3);
  const hasStoryCards = storyEvents.length === 3;
  const seenChoices = new Set<string>();
  const usedEdits = new Set<string>();
  const converted: QuizQuestion[] = source.map(item => {
    if (item === card && !hasStoryCards) {
      const answer = sentenceWords(item.answer);
      return { id: item.id, type: 'arrange', skill: 'structure',
        prompt: '단어 카드로 문장을 만들어요.\n' + translationCue(item),
        options: mix(answer, item.id), answer, explanation: item.answer };
    }
    if (item === storyOrder && hasStoryCards) {
      return { id: item.id, type: 'arrange', skill: 'story',
        prompt: withPassage('What happened first? Put the events in order.', item.passage, true),
        options: mix(storyEvents, item.id), answer: storyEvents, explanation: storyEvents.join('\n') };
    }
    const skill = sourceSkill(item);
    const prompt = withPassage(formatSourcePrompt(item, isGR), item.passage, isGR);
    if (!item.distractors.length) {
      return { id: item.id, type: 'write', skill, answerMode: 'sentence', prompt, options: [], answer: [item.answer],
        acceptedAnswers: item.acceptedAnswers, explanation: item.answer };
    }
    const choices = [item.answer, ...item.distractors];
    const key = /_{2,}/.test(prompt)
      ? prompt.replace(/\W/g, '').toLowerCase() + '|' + item.answer.toLowerCase()
      : [...choices].sort().join('|');
    if (seenChoices.has(key)) {
      const edit = grammarEditor(source, item.id, usedEdits, isGR);
      if (edit) return edit;
    }
    seenChoices.add(key);
    return { id: item.id, type: 'vocabulary', skill, keepOptions: true, prompt,
      options: mix(choices, item.id), answer: [item.answer], explanation: feedback(item) };
  });

  const extras = buildTextbookExtras(source, converted, card);
  const remaining = [...converted, ...extras];
  const take = (predicate: (question: QuizQuestion) => boolean) => {
    const index = remaining.findIndex(predicate);
    return index < 0 ? undefined : remaining.splice(index, 1)[0];
  };

  const match = take(question => question.type === 'match')!;
  const sentenceCard = take(question => question.type === 'arrange' && question.skill === 'structure')!;
  const shortWrite = take(question => question.id.endsWith('-GAP'))!;
  const finalWrite = take(question => question.type === 'write' && question.answerMode === 'sentence')!;
  const secondCard = take(question => question.type === 'arrange')!;
  const phases = [[match], [sentenceCard, shortWrite], [secondCard], [finalWrite]];
  const preferences = [
    ['vocabulary', 'structure', 'vocabulary', 'vocabulary'],
    ['structure', 'vocabulary', 'structure'],
    ['story', 'structure', 'story', 'story'],
    ['story', 'structure', 'vocabulary', 'structure'],
  ] as const;
  for (const [stageIndex, phase] of phases.entries()) {
    const skill = preferences[stageIndex][0];
    phase.push(take(question => question.skill === skill && question.type === 'vocabulary')
      || take(question => question.type === 'vocabulary')!);
  }
  for (const stageIndex of [2, 0, 1, 3]) {
    const phase = phases[stageIndex];
    for (const skill of preferences[stageIndex].slice(1)) {
      const next = take(question => question.skill === skill && question.type === 'vocabulary'
        && !phase.some(previous => previous.answer[0] === question.answer[0]))
        || take(question => question.type === 'vocabulary') || remaining.shift()!;
      phase.push(next);
    }
  }

  // Open each stage with a quick choice, then alternate between reading and doing.
  const stages = phases.map(([first, second, third, fourth, fifth], index) => {
    if (index === 0) return [second, first, third, fourth, fifth];
    if (index === 1) return [third, first, fourth, second, fifth];
    if (index === 2) return [second, third, first, fourth, fifth];
    return [second, third, fourth, first, fifth];
  });
  const allQuestions = stages.flat().map((question, index) => {
    // The meaning cue stays visible when easy mode adds choices to the blank.
    if (!question.id.endsWith('-GAP') || stageDifficulties[Math.floor(index / 5)] !== 'easy') return question;
    const candidates = source.flatMap(item => [item.answer, ...item.distractors])
      .filter(word => /^[a-zA-Z'-]+$/.test(word) && word.toLowerCase() !== question.answer[0].toLowerCase());
    const options = [...new Set(candidates)].slice(0, 2);
    if (options.length < 2) return question;
    return { ...question, type: 'vocabulary' as const, keepOptions: true,
      prompt: question.prompt.replace('써 보세요', '골라요'),
      options: mix([question.answer[0], ...options], question.id) };
  });
  const version = `practice-${createHash('sha256').update(JSON.stringify({ courseId, textbookTime, stageDifficulties, allQuestions })).digest('hex').slice(0, 20)}`;
  return { course_id: courseId, lesson_id: `교재 TIME ${String(textbookTime).padStart(2, '0')}`,
    title: `${courseId} · 교재 TIME ${String(textbookTime).padStart(2, '0')} ${isGR ? '영영·스토리 미션' : '단어·문장 탐험'}`, version,
    stageDifficulties: [...stageDifficulties],
    content_notice: isGR
      ? 'GR · 영어 뜻 찾기 → 이야기 속 어휘 → 문장 읽기 → 이야기 단서 찾기 → 영작 · 교재 TIME 기준'
      : 'GK · 쉬운 단어 → 이야기 속 단어 → 문장 만들기 → 주어·동사 찾기 → 이야기 이해 → 직접 쓰기 · 교재 TIME 기준',
    vocabulary: [], sentences: [], questions: allQuestions, audioFiles: {} };
}
