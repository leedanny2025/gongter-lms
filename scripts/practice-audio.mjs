// Records the English that practice quizzes read aloud into public/practice-audio.
//   node scripts/practice-audio.mjs          lists phrases that have no recording (exit 1 if any)
//   node scripts/practice-audio.mjs <dir>    records them; <dir> is a folder where `npm install kokoro-js` was run
// Optional SHARD=0/2 splits the recording between processes. Needs ffmpeg.
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import ts from 'typescript';

const nodeRequire = createRequire(import.meta.url);
const cache = new Map();
function load(file) {
  file = path.resolve(file);
  if (file.endsWith('.json')) return JSON.parse(fs.readFileSync(file, 'utf8'));
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} }; cache.set(file, mod);
  const code = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, esModuleInterop: true } }).outputText;
  const req = name => {
    const base = name.startsWith('@/') ? path.resolve('src', name.slice(2)) : path.resolve(path.dirname(file), name);
    const target = /^(@\/|\.)/.test(name) && [base, `${base}.ts`, `${base}.json`].find(fs.existsSync);
    return target ? load(target) : nodeRequire(name);
  };
  vm.runInThisContext(`(function(require,module,exports){${code}\n})`, { filename: file })(req, mod, mod.exports);
  return mod.exports;
}

const { buildTextbookLesson, textbookQuizCoverage } = load('src/lib/practice-bridge/textbook.ts');
const { buildRepeatLesson, repeatRounds } = load('src/lib/practice-bridge/repeat-lesson.ts');
const { answerToRead, audioFile, isEnglish } = load('src/components/student/practice-audio.ts');

// The same texts TextbookQuizPlayer.tsx passes to speakEnglish.
const phrases = new Set(["Let's go!"]);
const levels = [undefined, 'easy', 'standard', 'challenge'].map(level => level && Array(6).fill(level));
function* lessons() {
  for (const [courseId, times] of Object.entries(textbookQuizCoverage())) for (const time of times) {
    for (const level of levels) yield buildTextbookLesson(courseId, time, level);
    for (let round = 0; round < repeatRounds(courseId, time); round++) yield buildRepeatLesson(courseId, time, round);
  }
}
for (const lesson of lessons())
  for (const question of lesson.questions) {
    const parts = question.prompt.split('\n\n');
    const [instruction, ...cueLines] = (parts.length >= 3 ? parts.at(-1) : question.prompt).split('\n');
    const texts = [cueLines.length ? cueLines.find(isEnglish) : instruction, ...question.options, ...(question.matchLabels || []),
      question.type !== 'match' && answerToRead(cueLines, question.answer)];
    for (const text of texts) if (text && isEnglish(text)) phrases.add(text);
  }

const files = new Map();
for (const text of phrases) {
  const file = path.join('public', audioFile(text));
  if (files.has(file)) throw new Error(`Same file name for "${text}" and "${files.get(file)}"`);
  files.set(file, text);
}
const missing = [...files].filter(([file]) => !fs.existsSync(file));
const toolDir = process.argv[2];
if (!toolDir) {
  console.log(`${files.size} phrases, ${missing.length} without a recording`);
  for (const [, text] of missing.slice(0, 20)) console.log(' -', text);
  process.exit(missing.length ? 1 : 0);
}

const [shard, shards] = (process.env.SHARD || '0/1').split('/').map(Number);
const tool = createRequire(path.resolve(toolDir, 'package.json'));
const { KokoroTTS } = tool('kokoro-js');
const { env } = tool('@huggingface/transformers');
env.cacheDir = path.resolve(toolDir, 'models');
const voice = await KokoroTTS.from_pretrained('onnx-community/Kokoro-82M-v1.0-ONNX', { dtype: 'fp32', device: 'cpu' });
fs.mkdirSync('public/practice-audio', { recursive: true });
// Word cards such as "Hot," "hot" and "hot." sound the same, so one recording serves all of them.
const sound = text => text.split(' ').length > 2 || /[?!]/.test(text) ? text
  : text.replace(/^[^A-Za-z0-9]+|[^A-Za-z0-9)]+$/g, '').replace(/^[A-Z][a-z]/, start => start.toLowerCase());
const recorded = new Map([...files].filter(([file]) => fs.existsSync(file)).map(([file, text]) => [sound(text), file]));
const groups = new Map();
for (const [file, text] of missing) groups.set(sound(text), [...(groups.get(sound(text)) || []), file]);
const silence = 'silenceremove=start_periods=1:start_threshold=-45dB:start_silence=0.05';
let done = 0;
for (const [text, [file, ...same]] of [...groups].filter((_, i) => i % shards === shard)) {
  if (recorded.has(text)) { for (const copy of [file, ...same]) fs.copyFileSync(recorded.get(text), copy); continue; }
  // "crayon(s)" is read as "crayon", and a sentence ending makes a lone word sound finished.
  const line = text.replace(/\(s\)/g, '');
  // The voice rushes through sentences, so those are slowed down for young learners.
  const speed = line.split(' ').length > 2 ? 0.65 : 0.9;
  const audio = await voice.generate(/[.!?]["'”’]?$/.test(line) ? line : `${line}.`, { voice: 'af_heart', speed });
  const convert = () => execFileSync('ffmpeg', ['-v', 'error', '-y', '-f', 'wav', '-i', 'pipe:0', '-af',
    `${silence},areverse,${silence},areverse,loudnorm=I=-16:TP=-1.5,aresample=24000`, '-ac', '1', '-b:a', '40k', '-f', 'mp3', `${file}.part`],
  { input: Buffer.from(audio.toWav()), timeout: 20_000, killSignal: 'SIGKILL' });
  // ffmpeg very occasionally hangs on its input; a second run gets through.
  try { convert(); } catch { convert(); }
  fs.renameSync(`${file}.part`, file);
  for (const copy of same) fs.copyFileSync(file, copy);
  if (++done % 100 === 0) console.log(done);
}
console.log('recorded', done);
