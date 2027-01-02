"""Build the GK, GR and Grammar & Writing practice lessons from the two checked glossary workbooks.

Run: python3 scripts/import-glossary-lessons.py <GK001-GR104_단어_문장_문법_정리.xlsx> <Grammar_Writing_단어_문장_문법_정리.xlsx>
(needs openpyxl)
Only the '단어' and '문장' sheets are used. Their words, meanings, sentences and translations are kept as written.
The workbooks themselves are not copied into the repository.
"""
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path

import openpyxl

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "src/lib/practice-bridge/workbook/glossary-lessons.json"
DEFINITIONS = json.loads((ROOT / "data/textbook-source/gr-english-definitions.json").read_text(encoding="utf-8"))
LEVELS = {"기본": 0, "심화": 1, "추가": 2, "보충": 3}
# Korean spelling slips in the workbook.
SPELLING = {"이글루에요": "이글루예요", "꼬리에요": "꼬리예요", "친구에요": "친구예요", "해 질 녁": "해 질 녘", "사 는 하등": "사는 하등"}


def clean(value):
    text = " ".join(str(value or "").replace("’", "'").replace("‘", "'").replace("“", '"').replace("”", '"').split())
    for wrong, right in SPELLING.items():
        text = text.replace(wrong, right)
    return text


def table(sheet):
    header, *rows = sheet.values
    return [dict(zip(header, row)) for row in rows if row[0]]


def times_of(label):
    first, *last = map(int, re.findall(r"\d+", label))
    return list(range(first, (last or [first])[0] + 1))


def orderable(text):
    """A whole sentence short enough for the card-ordering questions (see sentenceWords)."""
    return 3 <= len(text.split()) <= 12


def unique(rows):
    """Questions need one English text per meaning, so a repeated one is used once."""
    found, seen = [], set()
    for row in rows:
        keys = {row[0].casefold(), row[1]}
        if not keys & seen:
            seen |= keys
            found.append(row)
    return found


def reading_lessons(path):
    """GK001-GR104."""
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    words, lines, titles = defaultdict(list), defaultdict(list), {}
    skipped = []
    for row in table(book["단어"]):
        key = row["교재"], row["TIME"]
        word, korean = clean(row["단어"]), clean(row["뜻"])
        definition = clean(row["영영 정의 (GR)"]) or (DEFINITIONS.get(word, "") if key[0].startswith("GR") else "")
        # A definition that repeats the word would give the answer away.
        if re.search(rf"\b{re.escape(word.lower())}\b", definition.lower()):
            definition = ""
        words[key].append((LEVELS.get(row["난이도 (GK)"], 0), [word, definition or korean, "", korean if definition else ""]))
        titles[key] = clean(row["유닛 · 제목"])
    for row in table(book["문장"]):
        text, korean = clean(row["문장"]), clean(row["해석"])
        # A few GK lines are cut before the quotation ("The panda says,").
        if re.search(r"""[.!?]["']?$""", text):
            # "Milo: Where do you live?" is the sentence after the speaker's name, as in its translation.
            text = re.sub(r"^(?:[A-Z][\w.']*|the)(?: [A-Z][\w.']*){0,2}: (?=\S)", "", text)
            korean = re.sub(r"^[^\s:]{1,12}(?: [^\s:]{1,12})?: (?=\S)", "", korean)
            lines[row["교재"], row["TIME"]].append([text, korean, ""])
        else:
            skipped.append(text)

    result = defaultdict(dict)
    for key, ranked in words.items():
        course, label = key
        times = times_of(label)
        study = [row for _, row in sorted(ranked, key=lambda item: item[0])]
        sentences = sorted(lines[key], key=lambda row: not orderable(row[0]))
        count = sum(orderable(row[0]) for row in sentences) or len(sentences)
        for index, time in enumerate(times):
            # TIMEs that share one glossary page share its words; each starts with a different part.
            start = count * index // len(times)
            result[course][time] = [unique(study[index::len(times)] + [row for i, row in enumerate(study) if i % len(times) != index]),
                                    unique(sentences[start:count] + sentences[:start] + sentences[count:]), [[titles[key], "", ""]]]
    for course, lessons in result.items():
        if not course.startswith("GR"):
            continue
        # The summary TIME that closes each GR unit has no glossary page, so it reviews the unit.
        for time in range(4, 37, 4):
            if time not in lessons:
                unit = [lessons[other] for other in range(time - 3, time)]
                review = [[part[column][i] for i in range(40) for part in unit if i < len(part[column])] for column in (0, 1)]
                review[1].sort(key=lambda row: not orderable(row[0]))
                lessons[time] = [unique(review[0][6:] + review[0][:6])[:12], unique(review[1])[:12], [["단원 복습", "", ""]]]
    print("cut lines left out:", Counter(skipped))
    return result


def grammar_lessons(path):
    """Basic 1-3, Intermediate 1-4 and Advanced 1-4."""
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    own, shared, lines, topics = defaultdict(list), defaultdict(list), defaultdict(lambda: defaultdict(list)), {}
    _, *overview = (row for row in book["한눈에 보기"].values if any(row))
    for course, _, label, topic, *_ in overview:
        if topic and re.fullmatch(r"TIME \d+", str(label)):
            topics[course, times_of(label)[0]] = clean(topic)
    for row in table(book["단어"]):
        times = times_of(row["TIME"])
        # "visited (visit)" is asked as "visited".
        word = re.sub(r"\s*\([^)]*\)", "", clean(row["단어"])).strip()
        if "~" in word:
            continue
        for time in times:
            (own if len(times) == 1 else shared)[row["교재"], time].append([word, clean(row["뜻"]), ""])
    for row in table(book["문장"]):
        text = clean(row["문장"])
        key = row["교재"], times_of(row["TIME"])[0]
        if row["주제"]:
            topics.setdefault(key, clean(row["주제"]))
        if re.search(r"""[.!?]["')]?$""", text) and len(text) <= 160 and "°" not in text:
            lines[key][row["구분"]].append([text, clean(row["해석"]), ""])

    result = defaultdict(dict)
    for course in dict.fromkeys(course for course, _ in own):
        for time in range(1, 37):
            unit = [other for other in range((time - 1) // 4 * 4 + 1, (time - 1) // 4 * 4 + 5) if other != time]
            # One line of each kind in turn, so statements, negatives and questions all come up.
            kinds = [unique(rows) for rows in lines[course, time].values()]
            sentences = [rows[i] for i in range(60) for rows in kinds if i < len(rows)]
            if sum(orderable(row[0]) for row in sentences) < 6:
                sentences += [row for other in unit for rows in lines[course, other].values() for row in rows]
            sentences.sort(key=lambda row: not orderable(row[0]))
            common = shared[course, time]
            turn = (time - 1) % 4 * 4
            study = own[course, time] + common[turn:] + common[:turn]
            if len(study) < 8:
                study += [rows[i] for i in range(20) for rows in (own[course, other] for other in unit) if i < len(rows)]
            result[course.upper().replace(" ", "")][time] = [unique(study)[:20], unique(sentences)[:12],
                                                             [[topics.get((course, time)) or "단원 복습", "", ""]]]
    return result


def main():
    result = {**reading_lessons(sys.argv[1]), **grammar_lessons(sys.argv[2])}
    result = {course: {time: lessons[time] for time in sorted(lessons)} for course, lessons in result.items()}
    for course, lessons in result.items():
        print(course, len(lessons), "TIMEs, fewest words", min(len(row[0]) for row in lessons.values()),
              "sentences", min(len(row[1]) for row in lessons.values()),
              "orderable", min(sum(orderable(line[0]) for line in row[1]) for row in lessons.values()))
    DEST.write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")


if __name__ == "__main__":
    main()
