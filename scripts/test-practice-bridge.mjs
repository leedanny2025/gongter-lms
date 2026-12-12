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
assert.ok(buildTextbookLesson('BASIC1', 1).questions.length === 20);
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
  for (const difficulty of ['easy', 'standard', 'challenge']) {
    const item = buildTextbookLesson('GR104', time, Array(4).fill(difficulty));
    assert.equal(item.questions.length, 20);
    assert.equal(item.questions.find(q => q.id.endsWith('-GAP')).type, difficulty === 'easy' ? 'vocabulary' : 'write');
    const answers = item.questions.map(q => ({ questionId: q.id, selected: [...q.answer] }));
    const result = gradePracticeSubmission({ ...submission, contentVersion: item.version, difficulties: item.stageDifficulties, answers }, now, item);
    assert.equal(result.score, 100);
  }
}
for (const [courseId, times] of Object.entries(coverage)) {
  for (const time of times) {
    const textbook = buildTextbookLesson(courseId, time);
    assert.ok(textbook, courseId + ' TIME ' + time);
    assert.equal(textbook.questions.length, 20);
    assert.equal(new Set(textbook.questions.map(question => question.id)).size, 20);
    if (!/^(?:BASIC|INTERMEDIATE)/.test(courseId))
      assert.equal(textbook.questions.filter(question => question.id.startsWith('X-')).length, 5);
    for (const question of textbook.questions) {
      assert.ok(question.answer.every(Boolean));
      if (question.type === 'vocabulary') {
        assert.ok(question.options.length >= 3 && question.options.length <= 4);
        assert.equal(new Set(question.options).size, question.options.length);
        assert.ok(question.options.includes(question.answer[0]));
      }
    }
    assert.ok(textbook.questions.some(question => question.type === 'write' && question.answerMode === 'short'), `${courseId} TIME ${time} needs a typed blank`);
    for (let stage = 0; stage < 4; stage++) {
      const stageQuestions = textbook.questions.slice(stage * 5, stage * 5 + 5);
      assert.ok(stageQuestions.some(question => question.type === 'vocabulary'), `${courseId} TIME ${time} stage ${stage} missing choice`);
      assert.ok(stageQuestions.some(question => question.type !== 'vocabulary'), `${courseId} TIME ${time} stage ${stage} missing active answer`);
    }
    for (const skill of (courseId === 'GK005' || /^(?:BASIC|INTERMEDIATE)/.test(courseId)) ? ['vocabulary', 'structure'] : ['vocabulary', 'structure', 'story'])
      assert.ok(textbook.questions.some(question => question.skill === skill), `${courseId} TIME ${time} missing ${skill}`);
    const match = textbook.questions.find(question => question.type === 'match');
    assert.ok(match?.matchLabels.length >= 2 && match.matchLabels.length <= 3);
    assert.equal(match.answer.length, match.matchLabels.length);
    assert.deepEqual([...match.options].sort(), [...match.answer].sort());
    assert.notDeepEqual(match.options, match.answer);
    const cardQuestions = textbook.questions.filter(question => question.type === 'arrange');
    assert.equal(cardQuestions.length, 2, `${courseId} TIME ${time} should have two card missions`);
    for (const cards of cardQuestions) {
      assert.notDeepEqual(cards.options, cards.answer);
      assert.equal(new Set(cards.options).size, cards.options.length);
      assert.deepEqual([...cards.options].sort(), [...cards.answer].sort());
    }
    const perfect = { ...submission, contentVersion: textbook.version,
      difficulties: textbook.stageDifficulties,
      answers: textbook.questions.map(question => ({ questionId: question.id, selected: [...question.answer] })) };
    assert.equal(gradePracticeSubmission(perfect, now, textbook).score, 100);
  }
}
const challengeLesson = buildTextbookLesson('GK003', 1, ['challenge', 'easy', 'standard', 'challenge']);
const challengeAnswers = challengeLesson.questions.map(question => ({ questionId: question.id, selected: [...question.answer] }));
const challengeSubmission = { ...submission, contentVersion: challengeLesson.version,
  difficulties: challengeLesson.stageDifficulties, answers: challengeAnswers };
assert.equal(gradePracticeSubmission(challengeSubmission, now, challengeLesson).score, 100);
const choiceIndex = challengeLesson.questions.findIndex((question, index) => index < 5 && question.type === 'vocabulary');
assert.notEqual(choiceIndex, -1);
const choice = challengeLesson.questions[choiceIndex];
assert.equal(choice.keepOptions, true);
challengeAnswers[choiceIndex].selected = [choice.options.find(option => option !== choice.answer[0])];
assert.equal(gradePracticeSubmission(challengeSubmission, now, challengeLesson).correctCount, 19);
const matchIndex = challengeLesson.questions.findIndex(question => question.type === 'match');
challengeAnswers[choiceIndex].selected = [...choice.answer];
challengeAnswers[matchIndex].selected.reverse();
assert.equal(gradePracticeSubmission(challengeSubmission, now, challengeLesson).correctCount, 19);
challengeAnswers[matchIndex].selected[0] = challengeAnswers[matchIndex].selected[1];
assert.throws(() => gradePracticeSubmission(challengeSubmission, now, challengeLesson), /답안을 확인/);
challengeAnswers[matchIndex].selected = [...challengeLesson.questions[matchIndex].answer];
assert.throws(() => gradePracticeSubmission({ ...challengeSubmission, difficulties: ['challenge'] }, now, challengeLesson));
assert.throws(() => gradePracticeSubmission({ ...challengeSubmission, difficulties: ['easy', 'easy', 'standard', 'challenge'] }, now, challengeLesson));
const settings = load('src/lib/practice-bridge/textbook-settings.ts');
const originalFetch = globalThis.fetch;
try {
  globalThis.fetch = async () => ({ ok: true, json: async () => null });
  assert.deepEqual(await settings.readTextbookDifficulties('GK003'), ['easy', 'standard', 'standard', 'challenge']);
  let saved;
  globalThis.fetch = async (url, options) => { saved = { url, options }; return { ok: true }; };
  await settings.writeTextbookDifficulties('GR101', ['standard', 'standard', 'challenge', 'challenge']);
  assert.match(saved.url, /textbookDifficulty\/GR101\.json$/);
  assert.equal(saved.options.method, 'PUT');
  await assert.rejects(() => settings.writeTextbookDifficulties('GR101', ['easy']));
} finally { globalThis.fetch = originalFetch; }
const lessonCount = Object.values(coverage).reduce((total, times) => total + times.length, 0);
console.log('Coverage:', Object.fromEntries(Object.entries(coverage).map(([id, times]) => [id, times.length])));
console.log('PASS: signed launch, ' + lessonCount + ' textbook TIME lessons with 20 questions, skill coverage, card ordering and difficulty-aware grading');
