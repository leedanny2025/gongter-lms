const assert = require('node:assert/strict');
const fs = require('node:fs');
const ts = require('typescript');
const vm = require('node:vm');

const mod = { exports: {} };
const code = ts.transpileModule(fs.readFileSync('src/lib/student-level-numbering.ts', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
vm.runInThisContext(`(function(require,module,exports){${code}\n})`)(require, mod, mod.exports);
const { compareStudentsByLevel, proposedStudentLevelNumbers, studentLevelNumbers } = mod.exports;

const students = [
  { id: 'a', name: '나학생', level: 'GK003', levelNumber: 'GK003-01' },
  { id: 'b', name: '가학생', level: 'GK003', levelNumber: 'GK003-02' },
  { id: 'c', name: '다학생', level: 'gk003' },
  { id: 'd', name: '라학생', level: 'PK001' },
];
assert.equal(studentLevelNumbers(students).get('c'), undefined, 'suggested numbers are not shown as confirmed');
assert.equal(proposedStudentLevelNumbers(students).get('c'), 'GK003-03');
assert.equal(proposedStudentLevelNumbers(students).get('d'), 'PK001-01');
assert.deepEqual([...students].sort(compareStudentsByLevel).map(s => s.id), ['d', 'a', 'b', 'c']);

const renamedAndAdded = [...students.map(s => s.id === 'a' ? { ...s, name: '하학생' } : s), { id: 'e', name: '가가학생', level: 'GK003' }];
assert.equal(studentLevelNumbers(renamedAndAdded).get('a'), 'GK003-01', 'renaming never changes a saved number');
assert.equal(studentLevelNumbers(renamedAndAdded).get('b'), 'GK003-02');
assert.equal(proposedStudentLevelNumbers(renamedAndAdded).get('e'), 'GK003-03', 'new students use the next number');

const moved = students.map(s => s.id === 'a' ? { ...s, level: 'GR101' } : s);
assert.equal(studentLevelNumbers(moved).get('a'), undefined, 'old level code is invalid after a level change');
assert.equal(proposedStudentLevelNumbers(moved).get('a'), 'GR101-01');
console.log('PASS: student numbers remain fixed after renaming and enrollment, and change only when level changes');
