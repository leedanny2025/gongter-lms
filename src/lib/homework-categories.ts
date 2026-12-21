export type HomeworkCategories = {
  computerTime?: string;
  textbookTime?: string;
  grammarTime?: string;
  other?: string;
};

export function homeworkCategoryText(value: HomeworkCategories): string {
  return [
    value.computerTime?.trim() && `컴퓨터 TIME ${value.computerTime.trim()}`,
    value.textbookTime?.trim() && `교재 TIME ${value.textbookTime.trim()}`,
    value.grammarTime?.trim() && `문법 TIME ${value.grammarTime.trim()}`,
    value.other?.trim() && `기타 ${value.other.trim()}`,
  ].filter(Boolean).join(' · ');
}
