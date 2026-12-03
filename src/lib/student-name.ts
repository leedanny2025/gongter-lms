export function normalizeStudentName(name: string): string {
  return name.replace(/\s/g, '').toLocaleLowerCase();
}
