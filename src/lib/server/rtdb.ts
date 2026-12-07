import { createSign } from 'node:crypto';

const DEFAULT_DATABASE_URL = 'https://gongteo--lms-default-rtdb.firebaseio.com';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const SCOPES = [
  'https://www.googleapis.com/auth/userinfo.email',
  'https://www.googleapis.com/auth/firebase.database',
].join(' ');

export class RtdbConfigError extends Error {
  constructor(message = 'RTDB credential is not configured') {
    super(message);
    this.name = 'RtdbConfigError';
  }
}

type ServiceAccount = { client_email: string; private_key: string };

type Credential =
  | { mode: 'secret'; secret: string }
  | { mode: 'service-account'; account: ServiceAccount };

let tokenCache: { token: string; exp: number } | null = null;

function assertServer() {
  if (typeof window !== 'undefined') {
    throw new Error('RTDB access is server-only');
  }
}

export function databaseUrl(): string {
  const raw = process.env.FIREBASE_DATABASE_URL?.trim() || DEFAULT_DATABASE_URL;
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new RtdbConfigError('FIREBASE_DATABASE_URL is not a valid URL');
  }
  const host = url.hostname;
  const allowed = host.endsWith('.firebaseio.com') || host.endsWith('.firebasedatabase.app');
  if (url.protocol !== 'https:' || !allowed || url.username || url.password) {
    throw new RtdbConfigError('FIREBASE_DATABASE_URL must be an https Firebase database host');
  }
  return url.origin;
}

function parseServiceAccount(raw: string): ServiceAccount {
  let text = raw.trim().replace(/^\uFEFF/, '');
  if (!text.startsWith('{')) {
    try {
      text = Buffer.from(text, 'base64').toString('utf8').trim();
    } catch {
      throw new RtdbConfigError('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
    }
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new RtdbConfigError('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
  }
  if (!parsed || typeof parsed !== 'object') {
    throw new RtdbConfigError('FIREBASE_SERVICE_ACCOUNT is not valid JSON');
  }
  const record = parsed as Record<string, unknown>;
  const clientEmail = record.client_email;
  const privateKey = record.private_key;
  if (typeof clientEmail !== 'string' || typeof privateKey !== 'string' || !privateKey.includes('BEGIN PRIVATE KEY')) {
    throw new RtdbConfigError('FIREBASE_SERVICE_ACCOUNT is missing client_email or private_key');
  }
  return { client_email: clientEmail, private_key: privateKey };
}

export function loadCredential(): Credential {
  assertServer();
  const accountRaw = process.env.FIREBASE_SERVICE_ACCOUNT?.trim();
  if (accountRaw) return { mode: 'service-account', account: parseServiceAccount(accountRaw) };
  const secret = process.env.FIREBASE_DATABASE_SECRET?.trim();
  if (secret) return { mode: 'secret', secret };
  throw new RtdbConfigError();
}

export function credentialKind(): 'service-account' | 'database-secret' | 'none' {
  if (process.env.FIREBASE_SERVICE_ACCOUNT?.trim()) return 'service-account';
  if (process.env.FIREBASE_DATABASE_SECRET?.trim()) return 'database-secret';
  return 'none';
}

function base64url(value: Buffer | string): string {
  return Buffer.from(value).toString('base64url');
}

export function buildServiceAccountAssertion(account: ServiceAccount, nowSec = Math.floor(Date.now() / 1000)): string {
  const header = base64url(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64url(JSON.stringify({
    iss: account.client_email,
    sub: account.client_email,
    scope: SCOPES,
    aud: TOKEN_URL,
    iat: nowSec,
    exp: nowSec + 3600,
  }));
  const signer = createSign('RSA-SHA256');
  signer.update(`${header}.${claim}`);
  signer.end();
  const signature = signer.sign(account.private_key).toString('base64url');
  return `${header}.${claim}.${signature}`;
}

async function serviceAccountToken(account: ServiceAccount): Promise<string> {
  const now = Math.floor(Date.now() / 1000);
  if (tokenCache && tokenCache.exp > now + 120) return tokenCache.token;
  const assertion = buildServiceAccountAssertion(account, now);
  const response = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    }),
    cache: 'no-store',
  });
  if (!response.ok) throw new Error(`RTDB token request failed (${response.status})`);
  const body = await response.json() as { access_token?: string; expires_in?: number };
  if (!body.access_token) throw new Error('RTDB token request returned no access_token');
  tokenCache = { token: body.access_token, exp: now + (body.expires_in || 3600) };
  return body.access_token;
}

function encodeDataPath(path: string): string {
  return path.split('/').filter(Boolean).map(encodeURIComponent).join('/');
}

export async function authorizedRequest(path: string, init: RequestInit = {}): Promise<Response> {
  const credential = loadCredential();
  const url = new URL(`${databaseUrl()}/${encodeDataPath(path)}.json`);
  const headers = new Headers(init.headers);
  if (credential.mode === 'secret') {
    url.searchParams.set('auth', credential.secret);
  } else {
    headers.set('Authorization', `Bearer ${await serviceAccountToken(credential.account)}`);
  }
  return fetch(url, { ...init, headers, cache: 'no-store' });
}

async function parseBody(response: Response): Promise<unknown> {
  if (!response.ok) throw new Error(`RTDB ${response.status}`);
  const text = await response.text();
  if (!text) return null;
  return JSON.parse(text) as unknown;
}

export async function rtdbGet(path: string): Promise<unknown> {
  return parseBody(await authorizedRequest(path));
}

export async function rtdbPut(path: string, data: unknown): Promise<unknown> {
  return parseBody(await authorizedRequest(path, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(data),
  }));
}

export async function rtdbDelete(path: string): Promise<void> {
  const response = await authorizedRequest(path, { method: 'DELETE' });
  if (!response.ok) throw new Error(`RTDB ${response.status}`);
}
