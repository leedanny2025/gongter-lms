const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ts = require('typescript');
const cache = new Map();
function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} }; cache.set(file, mod);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const req = name => name.startsWith('@/') ? load(path.join(__dirname, '../src', name.slice(2) + '.ts'))
    : name.startsWith('.') ? load(path.join(path.dirname(file), name + '.ts')) : require(name);
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(req, mod, mod.exports);
  return mod.exports;
}
const dir = path.join(__dirname, '../src/lib/vocab-sentences');
const { basic1Time1: lessons } = load(path.join(dir, 'basic1-time1.ts'));
const logic = load(path.join(dir, 'logic.ts'));

for (const lesson of lessons) {
  for (const step of [lesson.understand, lesson.natural, lesson.expression, ...lesson.build, lesson.recall]) {
    assert.notDeepEqual(step.task, step.again, `${lesson.word}: 다시 풀기는 다른 문제여야 한다`);
    for (const task of [step.task, step.again]) {
      const name = `${lesson.word}: ${task.ask || task.korean}`;
      if (task.kind === 'order') {
        assert.equal(new Set(task.chunks).size, task.chunks.length, name);
        assert.match(task.chunks[0], /^[A-Z]/, name);
        for (let i = 0; i < 40; i++) {
          const mixed = logic.shuffleChunks(task, 'seed' + i);
          assert.notDeepEqual(mixed, task.chunks, name);
          assert.deepEqual([...mixed].sort(), [...task.chunks, ...(task.extra ? [task.extra] : [])].sort(), name);
          assert.ok(!mixed.join('|').startsWith(task.chunks.join('|')), name);
        }
        assert.ok(!task.chunks.includes(task.extra), name);
      } else if (task.kind === 'type') {
        assert.equal(task.gap.split('___').length, 2, name);
        assert.equal(task.hint.length, task.answers[0].length, name);
        for (const answer of task.answers) {
          assert.ok(logic.checkTyped(answer.toUpperCase() + ' ', task), name);
          assert.ok(logic.checkTyped(logic.fillGap(task.gap, answer), task), name);
        }
        assert.ok(!logic.checkTyped('banana', task), name);
      } else {
        assert.equal(task.options.filter(option => option.ok).length, 1, name);
        assert.equal(new Set(task.options.map(option => option.text)).size, task.options.length, name);
        assert.ok(task.options.every(option => option.note), name);
        if (task.gap) assert.equal(task.gap.split('___').length, 2, name);
      }
    }
  }
  // 모범 문장은 우리 검사에 걸리지 않아야 한다.
  for (const model of lesson.write.flatMap(item => item.models)) assert.deepEqual(logic.checkWriting(model, lesson.forms).tips, [], model);
}
const tips = (text, word) => logic.checkWriting(text, [word]).tips.join(' ');
assert.match(tips('Weather is cold today.', 'cold'), /It's/);
assert.equal(tips('The weather is cold today.', 'cold'), '');
assert.match(tips('I cold today.', 'cold'), /am/);
assert.equal(tips('I’m cold today.', 'cold'), '');
assert.match(tips("It's fog today.", 'foggy'), /foggy/);
assert.match(tips("it's hot today", 'hot'), /대문자.*마침표/);

const { buildVocabRecord, commonMistakes } = load(path.join(dir, 'record.ts'));
const { vocabLessons } = load(path.join(dir, 'lessons.ts'));
const student = { id: 'student-001', name: '테스트' };
const now = new Date('2026-12-31T15:30:00Z');
const rightAnswer = task => task.kind === 'choice' ? task.options.find(option => option.ok).text : task.kind === 'order' ? task.chunks.join('|') : task.answers[0];
function submission(part) {
  const answers = {}, sentences = {};
  for (const lesson of vocabLessons(part)) {
    for (const { id, step } of logic.lessonSteps(lesson)) answers[id] = rightAnswer(step.task);
    lesson.write.forEach((_, index) => { sentences[logic.writeId(lesson, index)] = `It is ${lesson.word}.`; });
  }
  return { id: '123e4567-e89b-42d3-a456-426614174000', studentId: student.id, part, startedAt: '2026-12-31T15:20:00Z', answers, sentences };
}
for (const part of [1, 2]) {
  const record = buildVocabRecord(submission(part), student, now);
  assert.deepEqual([record.correctCount, record.total, record.sentences.length, record.durationSeconds], [14, 14, 4, 600]);
  assert.equal(record.date, '2027-01-01', '한국 날짜로 저장한다');
}
const missed = submission(1);
missed.answers['hot-understand'] = '너무 매워.'; missed.answers['hot-build-0'] = 'outside|to play'; missed.correctCount = 14;
const graded = buildVocabRecord(missed, student, now);
assert.equal(graded.correctCount, 12, '보낸 점수가 아니라 서버 채점을 쓴다');
assert.deepEqual(commonMistakes([graded, graded, buildVocabRecord(submission(1), student, now)]).map(item => [item.id, item.wrong, item.tries]),
  [['hot-understand', 2, 3], ['hot-build-0', 2, 3]]);
for (const broken of [null, {}, { ...submission(1), part: 3 }, { ...submission(1), id: '../x' }, { ...submission(1), answers: {} }, { ...submission(1), answers: undefined },
  { ...submission(1), sentences: { 'hot-write-0': 'x' } }, { ...submission(1), startedAt: 'x' }, { ...submission(1), studentId: 'student-002' }])
  assert.throws(() => buildVocabRecord(broken, student, now), error => error.name === 'Error' && /[가-힣]/.test(error.message));
console.log(`vocab sentences: ${lessons.length} words OK`);
