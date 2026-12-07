import assert from 'node:assert/strict';
import { generateKeyPairSync } from 'node:crypto';
import { readFileSync, readdirSync, statSync } from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import { authorizeWrite, scopeLmsData } from '../src/lib/server/access.ts';
import { originAllowed } from '../src/lib/server/origin.ts';
import { issueSessionToken, readSessionToken } from '../src/lib/server/session.ts';
import { buildServiceAccountAssertion, credentialKind, databaseUrl } from '../src/lib/server/rtdb.ts';

const root = path.resolve(import.meta.dirname, '..');

test('origin check accepts this site and rejects another site on the same parent domain', () => {
  assert.equal(originAllowed({ origin: 'https://gongter-lms.vercel.app', site: 'same-origin', hosts: ['internal.local'] }), true);
  assert.equal(originAllowed({ origin: 'https://evil.vercel.app', site: 'same-site', hosts: ['gongter-lms.vercel.app'] }), false);
  assert.equal(originAllowed({ origin: 'http://127.0.0.1:3456', site: null, hosts: ['127.0.0.1:3456', 'localhost:3456'] }), true);
  assert.equal(originAllowed({ origin: null, site: null, hosts: [] }), true);
});
test('rules deny every unauthenticated read and write', () => {
  const rules = JSON.parse(readFileSync(path.join(root, 'database.rules.json'), 'utf8'));
  assert.equal(rules.rules['.read'], false);
  assert.equal(rules.rules['.write'], false);
  const firebase = JSON.parse(readFileSync(path.join(root, 'firebase.json'), 'utf8'));
  assert.equal(firebase.database.rules, 'database.rules.json');
});

test('student view drops pins and phones and keeps that student’s course progress', () => {
  const scoped = scopeLmsData({
    students: {
      a: { id: 'a', name: '가영', pin: '1234', parentPhone: '010-1111-2222', dollars: 5, grade: '초5' },
      b: { id: 'b', name: '나영', pin: '9999', parentPhone: '010-3333-4444', dollars: 9 },
    },
    tests: {
      t1: { id: 't1', studentId: 'a', kind: 'course-progress', courseId: 'GT-1', time: 3, status: 'confirmed' },
      t2: { id: 't2', studentId: 'b', kind: 'course-progress', courseId: 'GT-2', time: 1, status: 'confirmed' },
    },
    homework: { h1: { id: 'h1', studentId: 'a', status: 'pending' } },
    conditions: { c1: { id: 'c1', name: '출석', amount: 4 } },
  }, { role: 'student', studentId: 'a' });

  const students = scoped.students as Record<string, Record<string, unknown>>;
  assert.deepEqual(Object.keys(students), ['a']);
  assert.equal(students.a.dollars, 5);
  assert.equal('pin' in students.a, false);
  assert.equal('parentPhone' in students.a, false);
  const tests = scoped.tests as Record<string, { studentId: string; kind: string }>;
  assert.deepEqual(Object.keys(tests), ['t1']);
  assert.equal(tests.t1.kind, 'course-progress');
  assert.equal((scoped.conditions as { c1: { name: string } }).c1.name, '출석');
});

test('teacher view keeps the fields the admin screens edit', () => {
  const tree = { students: { a: { pin: '1234', parentPhone: '010' } } };
  const scoped = scopeLmsData(tree, { role: 'admin' });
  assert.equal((scoped.students as { a: { pin: string } }).a.pin, '1234');
});

test('students cannot write another student’s record, pins, or approvals', () => {
  const student = { role: 'student' as const, studentId: 'a' };
  assert.equal(authorizeWrite(student, { path: 'lms/students/a', method: 'PUT', data: { id: 'a', pin: '0000' } }, null).ok, false);
  assert.equal(authorizeWrite(student, { path: 'lms/homework/h1', method: 'PUT', data: { id: 'h1', studentId: 'b', status: 'pending' } }, null).ok, false);
  assert.equal(authorizeWrite(student, { path: 'lms/homework/h1', method: 'PUT', data: { id: 'h1', studentId: 'a', status: 'confirmed' } }, null).ok, false);
  assert.equal(authorizeWrite(student, { path: 'lms/homework/h1', method: 'PUT', data: { id: 'h1', studentId: 'a', status: 'pending' } }, { studentId: 'b' }).ok, false);
  assert.equal(authorizeWrite(student, { path: 'lms/homework/h1', method: 'DELETE' }, null).ok, false);
  assert.equal(authorizeWrite(student, { path: 'lms/../secrets', method: 'PUT', data: { id: 'x' } }, null).ok, false);
  assert.equal(authorizeWrite(student, { path: 'lms/homework/h1', method: 'PUT', data: { id: 'h1', studentId: 'a', status: 'pending' } }, null).ok, true);
  assert.equal(authorizeWrite(student, { path: 'lms/homework/h1', method: 'PUT', data: { id: 'h1', studentId: 'a', status: 'agreed' } }, null).ok, false);
  assert.equal(authorizeWrite(student, { path: 'lms/homework/h1', method: 'PUT', data: { id: 'h1', studentId: 'a', status: 'submitted' } }, { studentId: 'a', status: 'agreed' }).ok, true);
  assert.equal(authorizeWrite(student, { path: 'lms/tests/t1', method: 'PUT', data: { id: 't1', studentId: 'a', status: 'pending', kind: 'course-progress' } }, null).ok, true);
});

test('teachers can write records and reset attendance only with a null body', () => {
  const admin = { role: 'admin' as const };
  assert.equal(authorizeWrite(admin, { path: 'lms/students/a', method: 'PUT', data: { id: 'a', parentPhone: '010' } }, null).ok, true);
  assert.equal(authorizeWrite(admin, { path: 'lms/attendance', method: 'PUT', data: null }, null).ok, true);
  assert.equal(authorizeWrite(admin, { path: 'lms/attendance', method: 'PUT', data: {} }, null).ok, false);
  assert.equal(authorizeWrite(admin, { path: 'lms/settings/other', method: 'PUT', data: { id: 'other' } }, null).ok, false);
});

test('session cookie round-trips and rejects a tampered token', () => {
  process.env.LMS_SESSION_SECRET = 'test-session-secret';
  const token = issueSessionToken({ role: 'student', studentId: 'a' });
  assert.ok(token);
  assert.equal(readSessionToken(token)?.role, 'student');
  assert.equal(readSessionToken(token.slice(0, -2) + (token.endsWith('a') ? 'b' : 'a')), null);
  assert.equal(readSessionToken(token, Date.now() + 20 * 60 * 60 * 1000), null);
  delete process.env.LMS_SESSION_SECRET;
  assert.equal(issueSessionToken({ role: 'admin' }), null);
});

test('service-account assertion requests the database scopes and does not embed the key', () => {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();
  const jwt = buildServiceAccountAssertion({ client_email: 'admin@example.iam.gserviceaccount.com', private_key: pem }, 1_700_000_000);
  const claim = JSON.parse(Buffer.from(jwt.split('.')[1], 'base64url').toString());
  assert.equal(claim.iss, 'admin@example.iam.gserviceaccount.com');
  assert.match(claim.scope, /firebase\.database/);
  assert.equal(claim.aud, 'https://oauth2.googleapis.com/token');
  assert.equal(jwt.includes(pem), false);
  assert.equal(jwt.includes('BEGIN PRIVATE KEY'), false);
});

test('database URL stays on a Firebase host', () => {
  process.env.FIREBASE_DATABASE_URL = 'https://evil.example/steal';
  assert.throws(() => databaseUrl(), /Firebase database host/);
  delete process.env.FIREBASE_DATABASE_URL;
  assert.equal(databaseUrl(), 'https://gongteo--lms-default-rtdb.firebaseio.com');
  assert.equal(credentialKind(), 'none');
});

test('homework-site URL builder keeps an auth query and rejects a userinfo secret', () => {
  const lmsResourceUrl = (base: string, resource: string) => {
    const url = new URL(base);
    if (url.protocol !== 'https:' || url.username || url.password) throw new Error('rejected');
    const prefix = url.pathname.replace(/\/+$/, '');
    url.pathname = `${prefix}/${resource}`.replace(/\/{2,}/g, '/');
    return url.toString();
  };
  const base = 'https://gongteo--lms-default-rtdb.firebaseio.com/?auth=secret-value';
  assert.equal(lmsResourceUrl(base, 'lms/students.json'), 'https://gongteo--lms-default-rtdb.firebaseio.com/lms/students.json?auth=secret-value');
  assert.equal(lmsResourceUrl(base, 'lms/tests.json'), 'https://gongteo--lms-default-rtdb.firebaseio.com/lms/tests.json?auth=secret-value');
  assert.throws(() => lmsResourceUrl('https://secret@gongteo--lms-default-rtdb.firebaseio.com/', 'lms/students.json'));
});

test('client source does not contain the database host or the old teacher password', () => {
  const banned = ['firebaseio.com', '8552', 'authenticated_8552'];
  const skip = new Set([path.normalize('src/lib/server')]);
  const files: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir)) {
      const full = path.join(dir, entry);
      if (statSync(full).isDirectory()) {
        if ([...skip].some(prefix => full.includes(`${path.sep}${prefix}${path.sep}`) || full.endsWith(prefix))) continue;
        walk(full);
      } else if (/\.(ts|tsx|js|jsx)$/.test(entry)) files.push(full);
    }
  };
  walk(path.join(root, 'src'));
  const clientFiles = files.filter(file => !file.includes(`${path.sep}src${path.sep}app${path.sep}api${path.sep}`) && !file.includes(`${path.sep}src${path.sep}lib${path.sep}server${path.sep}`));
  for (const file of clientFiles) {
    const text = readFileSync(file, 'utf8');
    for (const word of banned) assert.equal(text.includes(word), false, `${file} contains ${word}`);
  }
});
