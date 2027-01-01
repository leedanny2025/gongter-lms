"""Extract small, traceable quiz inputs from the corrected textbook tables.

Run: python3 scripts/import-textbook-study.py /path/to/folder
The folder holds 수정본_단어.csv, 수정본_문장.csv and 수정본_핵심 문법.csv.
The tables themselves are not copied into the repository.
"""
import csv
import json
import re
import sys
from collections import defaultdict
from pathlib import Path

DEST = Path(__file__).resolve().parents[1] / "src/lib/practice-bridge/workbook"
GOOD = {"교재 텍스트 추출", "기존 정리본", "본문 대조"}
# Every other verdict means the row is on hold and must stay out of quizzes.
CHECKED = "원문 대조됨·TIME/뜻/용도 검토"
BOOKS = [*(f"Basic {n}" for n in range(1, 4)), *(f"Intermediate {n}" for n in range(1, 5))]
# Brief Korean cues and word glosses reviewed against the matching workbook rows.
REVIEWED = {
    ("Intermediate 1", 3): (
        {"happy": "기쁜", "horse": "말", "woods": "숲", "parrot": "앵무새",
         "visit": "방문하다", "sing": "노래하다", "sunset": "해 질 무렵", "all day": "하루 종일"},
        {"Harry is a happy horse!": "해리는 행복한 말이에요!",
         "Today, Harry takes a walk in the woods.": "오늘 해리는 숲에서 산책해요.",
         "He visits Polly.": "그는 폴리를 찾아가요.",
         "Polly is a big parrot.": "폴리는 큰 앵무새예요.",
         "Polly likes to sing.": "폴리는 노래하기를 좋아해요.",
         "Harry goes home at sunset.": "해리는 해 질 무렵 집에 가요."}),
    ("Intermediate 2", 1): (
        {"feathers": "깃털", "wings": "날개", "beak": "부리", "hen": "암탉",
         "hatch": "부화하다", "coop": "닭장", "rooster": "수탉", "egg": "알"},
        {"A chicken is a type of bird.": "닭은 새의 한 종류예요.",
         "Feathers cover the bodies of chickens.": "깃털이 닭의 몸을 덮고 있어요.",
         "Hens are female chickens.": "암탉은 암컷 닭이에요.",
         "Hens lay their eggs.": "암탉은 알을 낳아요.",
         "Roosters are male chickens.": "수탉은 수컷 닭이에요."}),
    ("Intermediate 3", 3): (
        {"twin": "쌍둥이", "trick": "장난", "worm": "벌레", "bread": "빵",
         "glue": "풀", "shoes": "신발", "mustache": "콧수염", "hide": "숨다"},
        {"Olivia and Sophia are twin sisters.": "올리비아와 소피아는 쌍둥이 자매예요.",
         "Sophia plays tricks on Olivia.": "소피아는 올리비아에게 장난을 쳐요.",
         "She put a toy worm in Olivia's bread.": "그녀는 올리비아의 빵에 장난감 벌레를 넣었어요.",
         "Olivia screamed and jumped into the air.": "올리비아는 소리를 지르며 껑충 뛰었어요.",
         "Her mom had to help Olivia wash the shoes.": "엄마가 올리비아가 신발을 씻는 것을 도와줘야 했어요.",
         "She had an idea!": "그녀에게 좋은 생각이 떠올랐어요!"}),
}
SKIP_LINE = re.compile(r"^(?:topic|example|practice|answer|exercise|unit|lesson|look and|choose|complete|fill in|match |circle |underline |check |write |read |listen )\b", re.I)


def clean(value):
    return " ".join(str(value or "").split())


def main():
    folder = Path(sys.argv[1])
    lessons = defaultdict(lambda: [[], [], []])
    for lane, name in enumerate(("단어", "문장", "핵심 문법")):
        with open(folder / f"수정본_{name}.csv", encoding="utf-8-sig", newline="") as table:
            rows = list(csv.DictReader(table))
        for row in rows:
            if row["기존상태"] not in GOOD or row["학습사용판정"] != CHECKED:
                continue
            book, part, kind, value, page = (row[key] for key in ("교재", "권파트", "구분", "원본항목", "쪽"))
            translation = row["뜻해석설명"]
            time_match = re.fullmatch(r"TIME (\d{2})", row["교재TIME"])
            if book not in BOOKS or not time_match or not value:
                continue
            time = int(time_match[1])
            if not 1 <= time <= 36 or part != "ABC"[(time - 1) // 12]:
                continue
            text, meaning = clean(value), clean(translation)
            if lane == 0 and (not re.fullmatch(r"[A-Za-z][ A-Za-z’'-]{0,39}", text) or not re.search(r"[가-힣]", meaning) or len(meaning) > 45):
                continue
            if lane == 1 and (not re.fullmatch(r"[A-Z][A-Za-z ,’'\-!?]{3,95}[.!?]", text)
                               or re.search(r"[.!?]\s", text) or SKIP_LINE.search(text)
                               or not 3 <= len(text.split()) <= 12):
                continue
            if lane == 2 and (not re.search(r"[가-힣A-Za-z]", text) or len(text) > 54
                               or kind not in {"교재 문법 포인트", "문법"}):
                continue
            record = lessons[book, time][lane]
            if not any(entry[0].casefold() == text.casefold() for entry in record):
                record.append([text, meaning if lane != 2 else "", clean(page)])

    for key, (glossary, cues) in REVIEWED.items():
        words, sentences, _ = lessons[key]
        source_text = " ".join(item[0] for item in sentences).lower()
        new_words = [[word, gloss, ""] for word, gloss in glossary.items()
                     if re.search(r"(?<![a-z])" + re.escape(word) + r"(?![a-z])", source_text)]
        names = {word.casefold() for word, *_ in new_words}
        words[:] = new_words + [row for row in words if row[0].casefold() not in names]
        for row in sentences:
            row[1] = row[1] or cues.get(row[0], "")

    for book in BOOKS:
        result = {}
        for (course, time), (words, sentences, topics) in sorted(lessons.items()):
            if course != book or len({row[1] for row in words}) < 6 or len(sentences) < 4:
                continue
            # Prioritize rows students can translate and still keep varied English examples.
            translated = [item for item in sentences if re.search(r"[가-힣]", item[1])]
            untranslated = [item for item in sentences if item not in translated]
            result[time] = [words[:8], (translated[:6] + untranslated)[:10], topics[:1]]
        key = book.lower().replace(" ", "")
        (DEST / f"{key}.json").write_text(json.dumps(result, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
        print(book, len(result))


if __name__ == "__main__":
    main()
