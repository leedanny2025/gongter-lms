import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import ts from 'typescript';
const nodeRequire = createRequire(import.meta.url);

const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} }; cache.set(file, mod);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true, resolveJsonModule: true } }).outputText;
  const req = name => {
    if (name.startsWith('@/')) return load(path.resolve('src', name.slice(2)));
    if (!name.startsWith('.')) return requireModule(name);
    const base = path.resolve(path.dirname(file), name);
    const target = [base, `${base}.ts`, `${base}.json`].find(fs.existsSync);
    if (!target) throw new Error(`Missing test module: ${name}`);
    return load(target);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(req, mod, mod.exports);
  return mod.exports;
}
function requireModule(name) { return nodeRequire(name); }

process.env.PRACTICE_SIGNING_SECRET = 'local-test-secret-with-more-than-thirty-two-characters';
const { signTicket, verifyTicket } = load('src/lib/practice-bridge/auth.ts');
const { gradePracticeSubmission } = load('src/lib/practice-bridge/grade.ts');
const quiz = load('src/lib/practice-bridge/quiz.ts');
const lesson = quiz.legacyQuizLesson;
const now = new Date('2026-10-02T03:00:00Z');
const ticket = signTicket({ purpose: 'practice-launch', studentId: 's1788498346974', studentName: '테스트', expiresAt: Date.now() + 60000 });
assert.equal(verifyTicket(ticket, 'practice-launch')?.studentId, 's1788498346974');
assert.equal(verifyTicket(ticket, 'student-session'), null);
assert.equal(verifyTicket(ticket + 'x', 'practice-launch'), null);
const expired = signTicket({ purpose: 'practice-launch', studentId: 's1788498346974', expiresAt: 1 });
assert.equal(verifyTicket(expired, 'practice-launch'), null);
assert.equal(lesson.questions.length, 15);
const submission = { id: randomUUID(), contentVersion: lesson.version, startedAt: new Date(now.getTime() - 60000).toISOString(),
  answers: lesson.questions.map(question => ({ questionId: question.id, selected: [...question.answer] })) };
assert.equal(gradePracticeSubmission(submission, now, lesson).score, 100);
submission.answers[0].selected = [lesson.questions[0].options.find(option => option !== lesson.questions[0].answer[0])];
const graded = gradePracticeSubmission(submission, now, lesson);
assert.equal(graded.score, 93);
assert.equal(graded.correctCount, 14);
assert.throws(() => gradePracticeSubmission({ ...submission, answers: submission.answers.slice(1) }, now, lesson));
assert.throws(() => gradePracticeSubmission({ ...submission, contentVersion: 'wrong' }, now, lesson));
const progress = [
  { kind: 'course-progress', studentId: 's1', status: 'pending', courseId: 'GK004', time: 9, date: '2026-10-02' },
  { kind: 'course-progress', studentId: 's1', status: 'confirmed', courseId: 'GK003', time: 3, confirmedAt: '2026-09-30', date: '2026-09-30' },
  { kind: 'course-progress', studentId: 's1', status: 'confirmed', courseId: 'GK004', time: 4, confirmedAt: '2026-10-01', date: '2026-10-01' },
];
assert.equal(quiz.progressForPractice(progress, 's1').time, 4);
assert.deepEqual(quiz.selectedPracticeProgress(progress, 's1'), {courseId:'GK004',time:4,fallback:false});
assert.deepEqual(quiz.selectedPracticeProgress([], 's1'), {courseId:'GK003',time:3,fallback:true});
assert.equal(quiz.buildPracticeLesson('GK004', 4, {}), null);
assert.equal(quiz.buildPracticeLesson('GK003', 3, {})?.questions.length, 15);
const bank = Object.fromEntries(Array.from({length: 15}, (_, i) => {
  const item = { id: `authored-${i}`, courseId: 'GK004', time: 4, kind: i === 0 ? 'application' : 'word', prompt: `Prompt ${i}`, answer: i === 0 ? 'I like sunny days.' : `word${i}`, distractors: ['wrongA', 'wrongB'], vocabulary: i === 0 ? ['sunny'] : [], createdAt: new Date(2026, 9, 1, 0, i).toISOString() };
  return [item.id, item];
}));
const custom = quiz.buildPracticeLesson('GK004', 4, bank);
assert.equal(custom.questions.length, 15);
assert.equal(custom.questions[0].type, 'vocabulary');
const written = custom.questions.find(q => q.type === 'write');
assert.equal(written.vocabulary[0], 'sunny');
const writeAnswers = custom.questions.map(q => ({questionId:q.id,selected:[q.answer[0]]}));
const customSubmission = {...submission, contentVersion:custom.version, answers:writeAnswers};
assert.equal(gradePracticeSubmission(customSubmission, now, custom).score, 100);
writeAnswers[custom.questions.findIndex(q => q.type === 'write')].selected = ['i like SUNNY days'];
assert.equal(gradePracticeSubmission(customSubmission, now, custom).score, 100);
assert.equal(quiz.buildPracticeLesson('GK004', 5, bank), null);
const studentOnly = { p1: { id:'personal-1', studentId:'s1', courseId:'GK004', time:4, kind:'application', prompt:'Write a sentence', answer:'I like sunny days.', vocabulary:['sunny'], createdAt:'2026-10-02T00:00:00Z' } };
const own = quiz.buildPracticeLesson('GK004', 4, bank, studentOnly, 's1');
const other = quiz.buildPracticeLesson('GK004', 4, bank, studentOnly, 's2');
assert.equal(own.questions[0].id, 'personal-1');
assert.equal(own.questions.length, 15);
assert.equal(quiz.assignedQuestionCount('GK004',4,studentOnly,'s1'),1);
assert.equal(quiz.assignedQuestionCount('GK004',4,studentOnly,'s2'),0);
assert.equal(other.questions.some(q=>q.id==='personal-1'),false);
assert.equal(quiz.availableQuestionCount('GK004',4,{},studentOnly,'s1'),1);
assert.equal(quiz.buildPracticeLesson('GK004',4,{},studentOnly,'s1'),null);
assert.equal(quiz.buildPracticeLesson('GK004',5,bank,studentOnly,'s1'),null);
const { buildTextbookLesson, textbookQuizCoverage } = load('src/lib/practice-bridge/textbook.ts');
const coverage = textbookQuizCoverage();
assert.ok(coverage.BASIC1.includes(1));
assert.ok(coverage.GR101.includes(13));
assert.ok(coverage.GR101.includes(25));
assert.ok(coverage.GR102.includes(1));
assert.ok(buildTextbookLesson('BASIC1', 1).questions.length === 25);
assert.deepEqual(coverage.GK003, Array.from({ length: 36 }, (_, index) => index + 1));
assert.equal(buildTextbookLesson('GK003', 37), null);
assert.deepEqual(coverage.GR104, [1, 2, 3, 4]);
assert.equal(buildTextbookLesson('GR104', 5), null);
const gr104Source = load('src/lib/practice-bridge/gr104-vol1.ts').gr104Vol1Questions();
assert.equal(gr104Source.length, 60);
assert.equal(new Set(gr104Source.map(q => q.id)).size, 60);
for (const time of coverage.GR104) {
  const source = gr104Source.filter(q => q.textbookTime === time);
  assert.deepEqual(Object.fromEntries(['단어', '문장', '독해', '활용영작'].map(kind => [kind, source.filter(q => q.kind === kind).length])),
    { '단어': 5, '문장': 4, '독해': 4, '활용영작': 2 });
}
const { stageAt } = load('src/lib/practice-bridge/textbook-stages.ts');
for (const [course, times] of Object.entries(coverage)) {
  for (const time of times) {
    for (const level of ['easy', 'standard', 'challenge']) {
      const levels = Array(6).fill(level);
      const lesson = buildTextbookLesson(course, time, levels);
      const qs = lesson.questions;
      const context = course + ' TIME ' + time + ' ' + level;
      assert.deepEqual(lesson.stageSizes, [6, 5, 3, 4, 4, 3]);
      assert.equal(qs.length, 25, context);
      assert.equal(new Set(qs.map(q => q.id)).size, 25, context);
      assert.equal(qs[1].type, 'match');
      assert.ok(qs.slice(0, 14).every(q => q.skill === 'vocabulary'));
      assert.ok(qs.slice(6, 11).every(q => q.prompt.includes('_____')));
      assert.ok(qs.slice(11, 13).every(q => q.prompt.includes('\n\n')));
      assert.ok(qs.slice(14, 18).every(q => q.skill === 'structure' && q.type === 'vocabulary'));
      assert.ok(qs.slice(18, 21).every(q => q.type === 'arrange'));
      assert.ok(qs.slice(22).every(q => q.skill === 'story' && q.prompt.includes('\n\n')));
      assert.equal(qs[8].type, level === 'easy' ? 'vocabulary' : 'write');
      for (const [i, q] of qs.entries()) {
        assert.ok(stageAt(i, lesson.stageSizes) >= 0);
        assert.notEqual(q.explanation.trim(), q.answer.join(' ').trim(), context + ' needs feedback beyond the answer');
        if (q.id.endsWith('-transfer')) assert.ok(q.explanation.includes('예요') || q.explanation.length > 20);
        assert.ok(q.prompt && q.explanation && q.answer.every(Boolean), context + ' ' + i);
        if (q.type === 'vocabulary') {
          assert.ok(q.options.length >= 2 && q.options.includes(q.answer[0]), context + ' ' + i);
        }
        if (['arrange', 'match'].includes(q.type)) {
          assert.deepEqual([...q.answer].sort(), [...q.options].sort(), context);
          assert.notDeepEqual(q.options, q.answer, context);
        }
        assert.equal(new Set(q.options).size, q.options.length, context);
      }
      const answers = qs.map(q => ({questionId: q.id, selected: [...q.answer]}));
      const result = gradePracticeSubmission({...submission, contentVersion:lesson.version, difficulties:levels, answers}, now, lesson);
      assert.equal(result.score, 100, context);
    }
  }
}
const challengeLesson = buildTextbookLesson('GK003', 1, ['challenge', 'easy', 'standard', 'easy', 'challenge', 'challenge']);
const challengeAnswers = challengeLesson.questions.map(question => ({ questionId: question.id, selected: [...question.answer] }));
const challengeSubmission = { ...submission, contentVersion: challengeLesson.version,
  difficulties: challengeLesson.stageDifficulties, answers: challengeAnswers };
assert.equal(gradePracticeSubmission(challengeSubmission, now, challengeLesson).score, 100);
const choiceIndex = challengeLesson.questions.findIndex((question, index) => index < 5 && question.type === 'vocabulary');
assert.notEqual(choiceIndex, -1);
const choice = challengeLesson.questions[choiceIndex];
assert.equal(choice.keepOptions, true);
challengeAnswers[choiceIndex].selected = [choice.options.find(option => option !== choice.answer[0])];
assert.equal(gradePracticeSubmission(challengeSubmission, now, challengeLesson).correctCount, 24);
const matchIndex = challengeLesson.questions.findIndex(question => question.type === 'match');
challengeAnswers[choiceIndex].selected = [...choice.answer];
challengeAnswers[matchIndex].selected.reverse();
assert.equal(gradePracticeSubmission(challengeSubmission, now, challengeLesson).correctCount, 24);
challengeAnswers[matchIndex].selected[0] = challengeAnswers[matchIndex].selected[1];
assert.throws(() => gradePracticeSubmission(challengeSubmission, now, challengeLesson), /답안을 확인/);
challengeAnswers[matchIndex].selected = [...challengeLesson.questions[matchIndex].answer];
assert.throws(() => gradePracticeSubmission({ ...challengeSubmission, difficulties: ['challenge'] }, now, challengeLesson));
assert.throws(() => gradePracticeSubmission({ ...challengeSubmission, difficulties: ['easy', 'easy', 'standard', 'challenge'] }, now, challengeLesson));
const settings = load('src/lib/practice-bridge/textbook-settings.ts');
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => ({ ok: true, json: async () => null });
  assert.deepEqual(await settings.readTextbookDifficulties('GK003'), ['easy', 'standard', 'standard', 'easy', 'standard', 'challenge']);
  globalThis.fetch = async () => ({ ok: true, json: async () => ['standard','easy','challenge','standard'] });
  assert.deepEqual(await settings.readTextbookDifficulties('GK003'), ['standard','easy','challenge','easy','easy','standard']);
  let saved;
  globalThis.fetch = async (url, options) => { saved = { url, options }; return { ok: true }; };
  await settings.writeTextbookDifficulties('GR101', Array(6).fill('standard'));
  assert.match(saved.url, /textbookDifficulty\/GR101\.json$/);
  assert.equal(saved.options.method, 'PUT');
  await assert.rejects(() => settings.writeTextbookDifficulties('GR101', ['easy']));
} finally { globalThis.fetch = originalFetch; }
const lessonCount = Object.values(coverage).reduce((total, times) => total + times.length, 0);
console.log('Coverage:', Object.fromEntries(Object.entries(coverage).map(([id, times]) => [id, times.length])));
console.log('PASS: signed launch, ' + lessonCount + ' textbook TIME lessons with 25 questions, skill coverage, card ordering and difficulty-aware grading');
