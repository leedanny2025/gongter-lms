const dayToNumber: Record<string, number> = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

export function cleanScheduleDays(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((day): day is string => typeof day === 'string' && day in dayToNumber))]
    .sort((a, b) => dayToNumber[a] - dayToNumber[b]);
}

export function numberedScheduleDays(value: unknown): number[] {
  return cleanScheduleDays(value).map(day => dayToNumber[day]);
}

export function resolveScheduleDays(local: number[] | undefined, basic: number[], fallback: number[]) {
  if (local?.length) return { days: local, source: 'local' as const };
  if (basic.length) return { days: basic, source: 'lms' as const };
  return { days: fallback, source: 'fallback' as const };
}
