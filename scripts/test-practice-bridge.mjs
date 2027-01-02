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
    if (name.startsWith('@/')) return load([name, name + '.ts'].map(item => path.resolve('src', item.slice(2))).find(fs.existsSync));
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
assert.deepEqual(Object.fromEntries(Object.entries(coverage).map(([course, times]) => [course, times.length])), {
  PK001: 30, PK002: 34, GK001: 36, GK002: 36, GK003: 36, GK004: 36, GK005: 36, GR101: 36, GR102: 36, GR103: 36, GR104: 36,
  BASIC1: 36, BASIC2: 36, BASIC3: 36, INTERMEDIATE1: 36, INTERMEDIATE2: 36, INTERMEDIATE3: 36, INTERMEDIATE4: 36,
  ADVANCED1: 36, ADVANCED2: 36, ADVANCED3: 36, ADVANCED4: 36 });
// Nothing in these TIMEs could be checked against the textbook, so they stay closed.
for (const [course, time] of [['PK001', 5], ['PK002', 3]]) assert.equal(buildTextbookLesson(course, time), null);
// These courses ask the words and sentences of the glossary workbooks.
const glossary = load('src/lib/practice-bridge/workbook/glossary-lessons.json');
assert.equal(Object.keys(glossary).length, 20);
for (const [course, lessons] of Object.entries(glossary)) for (const [time, [words, lines]] of Object.entries(lessons)) {
  const asked = buildTextbookLesson(course, Number(time)).questions;
  assert.equal(asked[0].answer[0], course.startsWith('GR') ? words[0][0] : words[0][1], course + ' ' + time);
  assert.equal(asked.find(question => question.id.endsWith('interpret-0')).answer[0], lines[0][1], course + ' ' + time);
}
const gr104Source = load('src/lib/practice-bridge/gr104-vol1.ts').gr104Vol1Questions();
assert.equal(gr104Source.length, 60);
assert.equal(new Set(gr104Source.map(q => q.id)).size, 60);
for (const time of [1, 2, 3, 4]) {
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
      assert.equal(new Set(qs[1].matchLabels).size, qs[1].matchLabels.length, context);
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
// Repeat practice: every set uses only the books' own words and sentences, each asked more than once.
const { buildRepeatLesson, repeatRounds } = load('src/lib/practice-bridge/repeat-lesson.ts');
const { repeatPartner, repeatQuestionCount } = load('src/lib/practice-bridge/repeat-courses.ts');
assert.equal(repeatPartner('BASIC1'), 'GK003');
assert.equal(repeatPartner('GK003'), 'BASIC1');
assert.equal(repeatPartner('ADVANCED1'), undefined);
let repeatSets = 0;
for (const [course, times] of Object.entries(coverage)) for (const time of times) {
  const rounds = repeatRounds(course, time);
  assert.ok(rounds >= 2, course + ' ' + time);
  const firstWords = new Set();
  for (let round = 0; round < rounds; round++, repeatSets++) {
    const set = buildRepeatLesson(course, time, round);
    const context = `${course} TIME ${time} set ${round}`;
    assert.equal(set.questions.length, repeatQuestionCount, context);
    assert.equal(new Set(set.questions.map(q => q.id)).size, repeatQuestionCount, context);
    for (const q of set.questions) {
      assert.ok(q.prompt && q.explanation && q.answer.every(Boolean), context);
      assert.equal(new Set(q.options).size, q.options.length, context);
      if (q.type === 'vocabulary') assert.ok(q.options.length === 3 && q.options.includes(q.answer[0]), context + q.prompt);
      if (q.id.includes('-fill-')) assert.ok(q.prompt.includes('_____'), context + q.prompt);
      if (q.type === 'match') assert.equal(new Set(q.matchLabels).size, 3, context);
    }
    firstWords.add(set.questions[0].prompt);
    const answers = set.questions.map(q => ({ questionId: q.id, selected: [...q.answer] }));
    assert.equal(gradePracticeSubmission({ ...submission, contentVersion: set.version, difficulties: set.stageDifficulties, answers }, now, set).score, 100, context);
  }
  assert.ok(firstWords.size >= 2, course + ' ' + time + ' moves on to other words');
  assert.equal(buildRepeatLesson(course, time, rounds).version, buildRepeatLesson(course, time, 0).version);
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
const game = load('src/lib/practice-bridge/game-progress.ts');
const stars = load('src/lib/practice-bridge/stars.ts');
assert.deepEqual([59, 60, 79, 80, 89, 90, 100].map(score => stars.starsOf({ score, quizLevel: 'easy' })), [0, 1, 1, 2, 2, 3, 3]);
assert.deepEqual(stars.streakBonusDates(['2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-01']), ['2027-01-01']);
assert.deepEqual(stars.streakBonusDates(['2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05']), []);
assert.deepEqual(stars.streakBonusDates(Array.from({ length: 9 }, (_, i) => `2026-12-0${i + 1}`)), ['2026-12-04', '2026-12-08']);
assert.deepEqual(['easy', 'normal', 'hard', undefined].map(quizLevel => stars.starsOf({ score: 92, quizLevel })), [3, 6, 9, 6]);
assert.deepEqual(game.textbookLessonOf('Basic 1 교재 TIME 07 연습 퀴즈'), { courseName: 'Basic 1', time: 7 });
assert.equal(game.textbookLessonOf('GK003 TIME 03 연습 퀴즈'), null);
const played = (date, subject, score, quizCorrectCount, studentId = 's1') => ({ studentId, kind: 'quiz-practice', subject, score, quizCorrectCount, date, submittedAt: date + 'T09:00:00Z' });
const played4 = [
  played('2026-12-28', 'GK003 교재 TIME 01 연습 퀴즈', 88, 22), played('2026-12-29', 'GK003 교재 TIME 01 연습 퀴즈', 60, 15),
  played('2026-12-26', 'GK003 TIME 03 연습 퀴즈', 100, 15), played('2026-12-30', 'GK003 교재 TIME 02 연습 퀴즈', 100, 25, 's2'),
];
{
  // Eight days in a row: two bonuses on top of the stars for the games, and a later gap takes none away.
  const days = Array.from({ length: 8 }, (_, i) => ({ studentId: 's1', kind: 'quiz-practice', subject: 'GK003 교재 TIME 01 연습 퀴즈', score: 100, quizLevel: 'easy', date: `2026-12-0${i + 1}` }));
  const now = game.practiceProgress(days, 's1', '2026-12-08');
  assert.deepEqual([now.stars, now.bonusCount, now.bonusToday], [8 * 3 + 2 * 6, 2, true]);
  const later = game.practiceProgress(days, 's1', '2026-12-20');
  assert.deepEqual([later.stars, later.bonusCount, later.streak], [36, 2, 0]);
}
{
  const again = played('2026-12-30', game.repeatSubject('GK003', 1), 100, 22);
  const progress = game.practiceProgress([again], 's1', '2026-12-30');
  assert.deepEqual([progress.stars, progress.best.size, progress.latest], [6, 0, null], 'repeat practice earns stars but passes no TIME');
  assert.equal(game.repeatCount([again], 's1', 'GK003', 1), 1);
  const set = buildRepeatLesson('GK003', 1, 0);
  assert.equal(`${set.course_id} ${set.lesson_id} 연습 퀴즈`, game.repeatSubject('GK003', 1));
}
const beforePractice = game.practiceProgress(played4, 's1', '2026-12-30');
assert.equal(beforePractice.streak, 2, 'yesterday keeps the streak alive until today ends');
assert.equal(beforePractice.stars, 12);
assert.deepEqual(beforePractice.best.get(game.lessonKey('GK003', 1)), { stars: 4, grades: { normal: 2 } });
assert.equal(game.practiceProgress([played('2026-12-30', 'GK003 교재 TIME 05 연습 퀴즈', 56, 14)], 's1', '2026-12-30').best.size, 0, 'below 60 is not passed');
assert.equal(beforePractice.best.has(game.lessonKey('GK003', 2)), false, 'other students do not count');
assert.deepEqual(beforePractice.week.map(day => day.done), [true, true, false, false, false, false, false]);
assert.equal(beforePractice.week[0].date, '2026-12-28');
assert.deepEqual(beforePractice.latest, { courseName: 'GK003', time: 1 });
assert.equal(game.practiceProgress(played4, 's1', '2026-12-31').streak, 0);
assert.equal(game.practiceProgress([played('2026-12-31', 'x', 0, 0), played('2027-01-01', 'x', 0, 0)], 's1', '2027-01-01').streak, 2);
// The practice version writes a record that is marked, so it never marks a lesson as passed.
const bridge = load('src/app/api/practice-bridge/route.ts');
const bridgeFetch = globalThis.fetch;
try {
  for (const practiceOnly of [true, false]) {
    const writes = [];
    const playedLesson = buildTextbookLesson('BASIC1', 1);
    globalThis.fetch = async (url, options = {}) => {
      if (options.method) writes.push(JSON.parse(options.body));
      const body = url.includes('/practiceLessons/') ? playedLesson : url.includes('/students/') ? { id: 's1788498346974', name: '테스트' } : null;
      return { ok: true, json: async () => body };
    };
    const launch = signTicket({ purpose: 'practice-launch', studentId: 's1788498346974', lessonVersion: playedLesson.version,
      expiresAt: Date.now() + 60000, level: 'hard', ...(practiceOnly && { practiceOnly }) });
    const response = await bridge.POST(new Request('http://localhost/api/practice-bridge', { method: 'POST', body: JSON.stringify({ ticket: launch,
      submission: { id: randomUUID(), startedAt: new Date(Date.now() - 60000).toISOString(), contentVersion: playedLesson.version,
        difficulties: playedLesson.stageDifficulties, answers: playedLesson.questions.map(q => ({ questionId: q.id, selected: [...q.answer] })) } }) }));
    assert.equal(response.status, 200);
    assert.equal((await response.json()).record.score, 100);
    assert.equal(writes.length, 1);
    assert.equal(writes[0].practiceOnly, practiceOnly || undefined);
    assert.equal(writes[0].quizLevel, 'hard');
    const progress = game.practiceProgress(writes, 's1788498346974', writes[0].date);
    assert.equal(progress.stars, 9);
    assert.equal(progress.best.size, practiceOnly ? 0 : 1);
  }
} finally { globalThis.fetch = bridgeFetch; }
const lessonCount = Object.values(coverage).reduce((total, times) => total + times.length, 0);
console.log('Coverage:', Object.fromEntries(Object.entries(coverage).map(([id, times]) => [id, times.length])));
console.log('Repeat practice sets:', repeatSets);
console.log('PASS: signed launch, ' + lessonCount + ' textbook TIME lessons with 25 questions, skill coverage, card ordering and difficulty-aware grading');
