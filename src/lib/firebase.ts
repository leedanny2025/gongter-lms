export async function fbSet(path: string, data: unknown) {
  await fetch('/api/db', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, data, method: 'PUT' }),
  }).catch(console.error);
}

export async function fbDelete(path: string) {
  await fetch('/api/db', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, method: 'DELETE' }),
  }).catch(console.error);
}

export async function fbGet(path = 'lms') {
  const res = await fetch(`/api/db?path=${path}`);
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}
export async function fbSetChecked(path: string, data: unknown) {
  const response = await fetch('/api/db', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path, data, method: 'PUT' }),
  }).catch(() => { throw new Error('연결이 원활하지 않아 저장하지 못했습니다. 입력 내용은 유지되니 다시 시도해 주세요.'); });
  const result = await response.json().catch(() => null);
  if (!response.ok || result?.ok !== true) throw new Error(response.status === 401 ? '관리자 로그인을 다시 확인해 주세요.' : '저장하지 못했습니다. 입력 내용은 유지되니 다시 시도해 주세요.');
}

