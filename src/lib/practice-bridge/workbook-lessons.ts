import { sentenceWords } from './textbook-extra';
import basic1 from './workbook/basic1.json';
import basic2 from './workbook/basic2.json';
import basic3 from './workbook/basic3.json';
import intermediate1 from './workbook/intermediate1.json';
import intermediate2 from './workbook/intermediate2.json';
import intermediate3 from './workbook/intermediate3.json';
import intermediate4 from './workbook/intermediate4.json';
import moreLessons from './workbook/more-lessons.json';
import glossaryLessons from './workbook/glossary-lessons.json';

type Course = Record<string, string[][][]>;
const books: Record<string, Course> = {
  BASIC1: basic1, BASIC2: basic2, BASIC3: basic3,
  INTERMEDIATE1: intermediate1, INTERMEDIATE2: intermediate2,
  INTERMEDIATE3: intermediate3, INTERMEDIATE4: intermediate4,
};

// scripts/add-textbook-lessons.py keeps only lessons with enough words and translated sentences.
const more: Record<string, Course> = moreLessons;

// scripts/import-glossary-lessons.py: GK001-GR104 from the teacher's word and sentence list, which comes first.
const glossary: Record<string, Course> = glossaryLessons;

export function workbookMaterial(courseId: string, time: number) {
  if (glossary[courseId]?.[time]) return glossary[courseId][time];
  const lesson = books[courseId]?.[time];
  return lesson && ready(lesson) ? lesson : more[courseId]?.[time];
}

function ready([words, lines]: string[][][]) {
  const meanings = new Set(words.map(row => row[1]));
  const translations = lines.filter(([english, gloss]) => /[가-힣]/.test(gloss) && gloss.length <= 120 && english);
  const orderable = translations.filter(([english]) => sentenceWords(english).length >= 3);
  if (words.length < 5 || meanings.size < 3 || orderable.length < 2) return false;
  const meaningQuestions = translations.filter(([english, gloss]) =>
    new Set(translations.filter(row => row[0] !== english && row[1] !== gloss).map(row => row[1])).size >= 2);
  const formQuestions = lines.filter(([english, gloss]) => {
    const middle = english.split(' ').slice(1, -1);
    const target = middle.find(word => /^(am|is|are|was|were|be|has|have|having|does|do|doing|can|cans|canning)$/.test(word));
    return target && (/[가-힣]/.test(gloss) || ['am', 'is', 'are'].includes(target));
  });
  return meaningQuestions.length + formQuestions.length >= 5;
}

export function workbookTimes(): Record<string, number[]> {
  const courses = [...new Set([...Object.keys(books), ...Object.keys(more), ...Object.keys(glossary)])];
  return Object.fromEntries(courses.map(course => {
    const times = new Set([...Object.keys(books[course] || {}), ...Object.keys(more[course] || {}), ...Object.keys(glossary[course] || {})].map(Number));
    return [course, [...times].filter(time => workbookMaterial(course, time))];
  }));
}
