async function postDb(body: unknown) {
  const res = await fetch('/api/db', {
    method: 'POST',
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) console.error(`db write ${res.status}`);
}

export async function fbSet(path: string, data: unknown) {
  await postDb({ path, data, method: 'PUT' }).catch(console.error);
}

export async function fbDelete(path: string) {
  await postDb({ path, method: 'DELETE' }).catch(console.error);
}

export async function fbGet(path = 'lms') {
  const res = await fetch(`/api/db?path=${encodeURIComponent(path)}`, {
    cache: 'no-store',
    credentials: 'same-origin',
  });
  if (!res.ok) throw new Error(`API ${res.status}`);
  return res.json();
}
