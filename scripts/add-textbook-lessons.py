"""Add lessons for textbook TIMEs that the older quiz sources do not cover.

Run: python3 scripts/add-textbook-lessons.py /path/to/folder   (needs openpyxl)
The folder holds the five corrected workbooks (공터_54권_…_수정본: PK, GK, GR, Basic, Intermediate).
A TIME gets a lesson only if the workbooks hold a checked word or sentence for it.
Meanings and translations that the textbooks leave empty come from data/textbook-source/study-cues-*.txt.
The workbooks themselves are not copied into the repository.
"""
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
CUES = ROOT / "data/textbook-source"
DEST = ROOT / "src/lib/practice-bridge/workbook/more-lessons.json"
# Any other status means the row is on hold and must stay out of quizzes.
CHECKED = re.compile(r"^(원문 대조됨|원문·TIME 확인|원문 확인 완료|확인 완료|기존 정리본|원문 근거 확인)")
LETTER_BOOKS = {"PK001": "단계 1", "GK001": "단계 1", "PK002": "단계 2", "GK002": "단계 2"}
# These TIMEs already have lessons from the quiz bank.
IN_BANK = {"GR101": {*range(1, 14), 25}, "GR102": {1}, "GR104": {1, 2, 3, 4}}
# The Intermediate book that teaches the same reading at the same TIME.
COMPANION = {"GR102": "Intermediate 2", "GR104": "Intermediate 4"}
# Word-list entries that are not study words (split phrases, names and function words).
SKIP_WORDS = {"up", "to", "on", "in", "if", "per", "also", "among", "most", "anything", "others"}
TOPIC_FIXES = {"Burrow see": "Burrow", "Farmer's Helpers — ee": "Farmer's Helpers", "Characters, Setting, and Events co)": "Characters, Setting, and Events", "Peace & Respo!": "Peace & Responsibility"}


def clean(value):
    return " ".join(str(value or "").replace("’", "'").split())


def korean(value):
    return bool(re.search("[가-힣]", value))


def table(sheet):
    rows = [list(row) for row in sheet.values]
    start = next(i for i, row in enumerate(rows) if sum(cell is not None for cell in row) >= 8)
    return [dict(zip(rows[start], row)) for row in rows[start + 1:] if any(row)]


def read_books(folder):
    words, lines, topics = defaultdict(dict), defaultdict(dict), {}
    for path in sorted(Path(folder).glob("*.xlsx")):
        book = openpyxl.load_workbook(path, read_only=True, data_only=True)
        for name, column, found in (("단어", "단어와 예문", words), ("문장", "문장 / 표현", lines), ("문법", "문법 / 학습 주제", None)):
            for row in table(book[name]):
                time = re.fullmatch(r"TIME (\d+)", str(row["교재 TIME"]))
                text = clean(row[column])
                if not time or not text:
                    continue
                key = row["교재"], int(time[1])
                if found is None:
                    if row["구분"] in {"목차의 학습 주제", "문법", "교재 문법 포인트"}:
                        topics.setdefault(key, text)
                elif CHECKED.match(str(row["검토 상태"])):
                    found[key].setdefault(text.casefold(), (text, clean(row["뜻 / 해석 / 설명"]), clean(row["출처 쪽"])))
    return words, lines, topics


def read_cues():
    glosses, sentences = {"GR": {}, "": {}, "고침": {}}, {}
    for path in sorted(CUES.glob("study-cues-*.txt")):
        group = glosses["GR" if path.stem.endswith("-gr") else ""]
        section = ""
        for line in path.read_text(encoding="utf-8").splitlines():
            if not line or line.startswith("#"):
                continue
            if line.startswith("["):
                section = line.strip("[]")
            elif section == "뜻 고침":
                glosses["고침"].update(item.strip().split("=", 1) for item in line.split(";"))
            elif section == "뜻":
                group.update(item.strip().split("=", 1) for item in line.split(";"))
            else:
                course, rest = (section, line) if section.startswith("단계") else line.split("|", 1)
                time, *items = rest.split("|")
                sentences[course, int(time)] = (
                    [tuple(item.lstrip("+").split("=", 1)) for item in items if item[0] != "@"],
                    [tuple(word.split("=", 1)) for item in items if item[0] == "@" for word in item[1:].split(";")])
    return glosses, sentences


def topic_of(text):
    text = re.sub(r"\s*\(.*$", "", text)
    text = re.sub(r"^(?:Main Story Reading|Comprehension Literature|Dialogue Speaking|Writing & Presentation)\s+", "", text)
    text = TOPIC_FIXES.get(text, text).replace("long 0", "long o").replace("LI", "Ll")
    if text == "00":
        return "oo"
    return text.lower() if re.fullmatch(r"[A-Za-z]{2}(?:, [A-Za-z]{2})+", text) and not re.match(r"([A-Z])\1", text, re.I) else text


def main():
    words, lines, topics = read_books(sys.argv[1])
    glosses, cues = read_cues()
    known = {english.casefold(): meaning for rows, _ in cues.values() for english, meaning in rows}
    unknown, result = defaultdict(list), {}
    from_book = written = 0

    def entries(course, time):
        """Checked words of one TIME with a meaning the student can read."""
        found = []
        for text, meaning, page in words.get((course, time), {}).values():
            if not re.fullmatch(r"[A-Za-z][ A-Za-z'-]{0,39}", text) or text.lower() in SKIP_WORDS:
                continue
            gloss = glosses["GR"].get(text.lower()) if course.startswith("GR") else \
                meaning if korean(meaning) and len(meaning) <= 45 else glosses[""].get(text)
            if course.startswith(("Basic", "Intermediate")):
                gloss = glosses["고침"].get(text, gloss)
            if gloss:
                found.append([text, gloss, page])
            else:
                unknown[course].append(f"{time}:{text}")
        return found

    courses = [*LETTER_BOOKS, "GR101", "GR102", "GR104", "Basic 2", "Basic 3", *(f"Intermediate {n}" for n in range(1, 5))]
    for course in courses:
        lessons = {}
        for time in range(1, 37):
            own_lines = lines.get((course, time), {})
            cue_lines, cue_words = cues.get((LETTER_BOOKS.get(course, course), time), ([], []))
            if time in IN_BANK.get(course, ()) or not (words.get((course, time)) or own_lines):
                continue
            if course.startswith(("Basic", "Intermediate")) and not cue_lines:
                continue
            chosen = [(text, own_lines.get(text.casefold(), ("", "", ""))) for text, _ in cue_lines]
            picked = [[text, row[1] if korean(row[1]) else known[text.casefold()], row[2]] for text, row in chosen]
            picked += [[text, meaning if korean(meaning) else known.get(key, ""), page] for key, (text, meaning, page) in own_lines.items()
                       if re.fullmatch(r"[A-Z][A-Za-z ,'\-!?]{3,95}[.!?]", text) and 3 <= len(text.split()) <= 12]
            if sum(bool(row[1]) for row in picked) < 4 and course in COMPANION:
                picked += [[text, meaning, ""] for text, meaning in cues.get((COMPANION[course], time), ([], []))[0]]
            sentences, seen = [], set()
            for row in picked:
                if row[1] and row[0].casefold() not in seen and row[1] not in seen:
                    seen |= {row[0].casefold(), row[1]}
                    sentences.append(row)
            sentences = sentences[:6]

            size = 3 if course in LETTER_BOOKS else 4
            first = (time - 1) // size * size + 1
            text = " " + re.sub(r"[^a-z' -]", " ", " ".join(row[0] for row in sentences).lower()) + " "
            own = entries(course, time) + [[word, meaning, ""] for word, meaning in cue_words]
            own.sort(key=lambda row: f" {row[0].lower()} " not in text)
            lists = [entries(course, other) for other in range(first, first + size) if other != time]
            unit = [rows[i] for i in range(40) for rows in lists if i < len(rows)]
            unit.sort(key=lambda row: f" {row[0].lower()} " not in text)
            if course in LETTER_BOOKS:
                # Same topic first: words in this TIME's sentences, the PK/GK twin, then the other half of a theme.
                twin = course.replace("PK", "GK") if course[0] == "P" else course.replace("GK", "PK")
                in_lines = [[word, gloss, ""] for word, gloss in glosses[""].items() if word not in SKIP_WORDS and f" {word.lower()} " in text]
                pair = time + (3 if time % 6 == 3 else -3)
                theme = entries(course, pair) + entries(twin, pair) if time % 3 == 0 else []
                unit = (in_lines if time % 3 == 0 else []) + entries(twin, time) + theme + in_lines + unit
            study, seen = [], set()
            for index, row in enumerate(own + unit):
                if index >= len(own) and len(study) >= 6:
                    break
                if row[0].casefold() not in seen and row[1] not in seen:
                    seen |= {row[0].casefold(), row[1]}
                    study.append(row)
            if len(study) < 5 or len(sentences) < 2:
                print("  not enough:", course, time, len(study), "words", len(sentences), "sentences")
                continue
            from_book += sum(row[0].casefold() in own_lines for row in sentences)
            written += sum(row[0].casefold() not in own_lines for row in sentences)
            topic = topic_of(topics.get((course.replace("PK", "GK"), time)) or topics.get((course, time), ""))
            lessons[time] = [study[:8], sentences, [[topic, "", ""]] if 1 < len(topic) <= 54 else []]
        # GK001, GK002 and the GR books now come from import-glossary-lessons.py; here they only support the others.
        if not course.startswith(("GK", "GR")):
            result[course.upper().replace(" ", "")] = lessons
        print(course, len(lessons), "closed:", *(t for t in range(1, 37) if t not in lessons and t not in IN_BANK.get(course, ()) and (not course.startswith(("Basic", "Inter")) or (course, t) in cues)))
    print("sentences from the same TIME:", from_book, "others:", written)
    for course, items in unknown.items():
        print("no meaning", course, *dict.fromkeys(items))
    DEST.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
