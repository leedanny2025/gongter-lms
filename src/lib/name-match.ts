const CHOSUNG = ['ㄱ','ㄲ','ㄴ','ㄷ','ㄸ','ㄹ','ㅁ','ㅂ','ㅃ','ㅅ','ㅆ','ㅇ','ㅈ','ㅉ','ㅊ','ㅋ','ㅌ','ㅍ','ㅎ'];

export function chosungOf(value: string): string {
  return [...value].map(ch => {
    const code = ch.charCodeAt(0) - 0xAC00;
    return code >= 0 && code <= 11171 ? CHOSUNG[Math.floor(code / 28 / 21)] : ch;
  }).join('');
}

export function matchName(name: string, query: string): boolean {
  const q = query.trim();
  if (!q) return false;
  if (name.includes(q)) return true;
  if ([...q].every(ch => CHOSUNG.includes(ch))) return chosungOf(name).includes(q);
  return false;
}
