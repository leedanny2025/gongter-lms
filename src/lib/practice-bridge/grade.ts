import { stageAt } from './textbook-stages';
import type { QuizLesson } from './quiz';
import { normalizeWrittenAnswer } from './quiz';

type Difficulty = 'easy' | 'standard' | 'challenge';
type Submission = { id: string; startedAt: string; contentVersion: string; difficulties?: Difficulty[]; answers: { questionId: string; selected: string[] }[] };

export function gradePracticeSubmission(value: unknown, now: Date, lesson: QuizLesson) {
  if (!value || typeof value !== 'object') throw new Error('답안 형식이 올바르지 않아요.');
  const submission = value as Submission;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(submission.id || '')) throw new Error('풀이 번호가 올바르지 않아요.');
  if (submission.contentVersion !== lesson.version) throw new Error('문제 버전이 달라요. 퀴즈를 다시 열어 주세요.');
  const started = Date.parse(submission.startedAt);
  if (!Number.isFinite(started) || started > now.getTime() + 60_000 || now.getTime() - started > 2 * 60 * 60 * 1000) throw new Error('퀴즈 시간이 지났어요. 다시 시작해 주세요.');
  if (!Array.isArray(submission.answers) || submission.answers.length !== lesson.questions.length) throw new Error(`${lesson.questions.length}문제를 모두 풀어 주세요.`);
  if (lesson.stageDifficulties && JSON.stringify(submission.difficulties) !== JSON.stringify(lesson.stageDifficulties))
    throw new Error('관리자가 설정한 난이도로 다시 시작해 주세요.');
  if (submission.difficulties && (!Array.isArray(submission.difficulties)
    || submission.difficulties.length !== (lesson.stageSizes?.length ?? Math.ceil(lesson.questions.length / 5))
    || submission.difficulties.some(level => !['easy', 'standard', 'challenge'].includes(level))))
    throw new Error('난이도 선택을 확인해 주세요.');
  const review = lesson.questions.map((question, index) => {
    const answer = submission.answers[index];
    if (!answer || answer.questionId !== question.id || !Array.isArray(answer.selected)) throw new Error('답안 순서를 확인해 주세요.');
    const selected = answer.selected;
    const typedChallenge = (lesson.stageDifficulties || submission.difficulties)?.[stageAt(index, lesson.stageSizes)] === 'challenge' && question.type === 'vocabulary' && !question.keepOptions;
    if (question.type === 'write') {
      if (selected.length !== 1 || typeof selected[0] !== 'string' || !selected[0].trim() || selected[0].length > 500) throw new Error('문장 답안을 확인해 주세요.');
    } else if (typedChallenge) {
      if (selected.length !== 1 || typeof selected[0] !== 'string' || !selected[0].trim() || selected[0].length > 200)
        throw new Error('직접 입력한 답을 확인해 주세요.');
    } else {
      const count = question.type === 'match' ? question.matchLabels?.length : question.type === 'arrange' ? question.options.length : 1;
      if (selected.length !== count || new Set(selected).size !== selected.length || selected.some(item => typeof item !== 'string' || !question.options.includes(item))) throw new Error('답안을 확인해 주세요.');
    }
    const correct = question.type === 'write' ? [question.answer[0], ...(question.acceptedAnswers || [])].some(value => normalizeWrittenAnswer(selected[0]) === normalizeWrittenAnswer(value)) : typedChallenge
      ? normalizeWrittenAnswer(selected[0]) === normalizeWrittenAnswer(question.answer[0]) :
      selected.length === question.answer.length && selected.every((item, answerIndex) => item === question.answer[answerIndex]);
    return { questionId: question.id, type: question.type, skill: question.skill, prompt: question.prompt,
      selected, expected: question.answer, correct, explanation: question.explanation };
  });
  const correctCount = review.filter(item => item.correct).length;
  return { submission, review, correctCount, score: Math.round(correctCount / review.length * 100), durationSeconds: Math.max(0, Math.round((now.getTime() - started) / 1000)) };
}
