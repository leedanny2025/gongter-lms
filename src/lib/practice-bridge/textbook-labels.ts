export function textbookCourseName(courseId: string) {
  return courseId.replace(/^BASIC([1-3])$/, 'Basic $1').replace(/^INTERMEDIATE([1-4])$/, 'Intermediate $1');
}

export function textbookVolumeLabel(courseId: string, volume: number) {
  return /^(BASIC|INTERMEDIATE)/.test(courseId) ? '파트 ' + 'ABC'[volume - 1] : 'Vol. ' + volume;
}
