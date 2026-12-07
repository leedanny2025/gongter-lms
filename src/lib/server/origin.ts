export function originAllowed(input: { origin: string | null; site: string | null; hosts: string[] }): boolean {
  if (input.site === 'same-origin' || input.site === 'none') return true;
  if (!input.origin) return input.site !== 'cross-site' && input.site !== 'same-site';
  let originHost = '';
  try { originHost = new URL(input.origin).host; } catch { return false; }
  return input.hosts.some(host => host === originHost);
}
