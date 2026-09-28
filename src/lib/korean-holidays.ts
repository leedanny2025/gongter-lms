// 2026–2027 national holidays and substitute holidays, based on the Korea
// Astronomy and Space Science Institute's yearly calendar/almanac. 2026's
// Labor Day and Constitution Day reflect their later public-holiday changes.
// Refresh this list when a new almanac or temporary holiday is announced.
// https://astro.kasi.re.kr/life/post/almanac
// https://www.moel.go.kr/news/enews/report/enewsView.do?news_seq=19254
const HOLIDAYS: Record<string, Record<string, string>> = {
  '2026': {
    '01-01': '신정',
    '02-16': '설날 연휴', '02-17': '설날', '02-18': '설날 연휴',
    '03-01': '삼일절', '03-02': '삼일절 대체공휴일',
    '05-01': '노동절', '05-05': '어린이날', '05-24': '부처님오신날', '05-25': '부처님오신날 대체공휴일',
    '06-03': '지방선거일', '06-06': '현충일', '07-17': '제헌절',
    '08-15': '광복절', '08-17': '광복절 대체공휴일',
    '09-24': '추석 연휴', '09-25': '추석', '09-26': '추석 연휴',
    '10-03': '개천절', '10-05': '개천절 대체공휴일', '10-09': '한글날',
    '12-25': '성탄절',
  },
  '2027': {
    '01-01': '신정',
    '02-06': '설날 연휴', '02-07': '설날', '02-08': '설날 연휴', '02-09': '설날 대체공휴일',
    '03-01': '삼일절',
    '05-01': '노동절', '05-03': '노동절 대체공휴일', '05-05': '어린이날', '05-13': '부처님오신날',
    '06-06': '현충일', '07-17': '제헌절', '07-19': '제헌절 대체공휴일',
    '08-15': '광복절', '08-16': '광복절 대체공휴일',
    '09-14': '추석 연휴', '09-15': '추석', '09-16': '추석 연휴',
    '10-03': '개천절', '10-04': '개천절 대체공휴일', '10-09': '한글날', '10-11': '한글날 대체공휴일',
    '12-25': '성탄절', '12-27': '성탄절 대체공휴일',
  },
};

export function koreanHoliday(date: string): string | null {
  return HOLIDAYS[date.slice(0, 4)]?.[date.slice(5)] ?? null;
}

export function hasKoreanHolidayYear(year: string): boolean {
  return Object.hasOwn(HOLIDAYS, year);
}

export function koreanHolidaysBetween(start: string, end: string): { date: string; name: string }[] {
  const result: { date: string; name: string }[] = [];
  for (let day = new Date(`${start}T12:00:00`); day <= new Date(`${end}T12:00:00`); day.setDate(day.getDate() + 1)) {
    const date = `${day.getFullYear()}-${String(day.getMonth() + 1).padStart(2, '0')}-${String(day.getDate()).padStart(2, '0')}`;
    const name = koreanHoliday(date);
    if (name) result.push({ date, name });
  }
  return result;
}
