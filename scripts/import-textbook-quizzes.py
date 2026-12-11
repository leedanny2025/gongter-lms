"""Build the textbook-time quiz bank from the GPT project workbooks.

Run from the repository root: python3 scripts/import-textbook-quizzes.py
"""

from __future__ import annotations

import json
from collections import Counter
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "textbook-source"
OUTPUT = ROOT / "src" / "lib" / "textbook-quiz-bank.json"

# The regenerated GK005 workbook repeats the same wrong choice in these rows.
# Keep the source workbook intact and repair only the published quiz choices.
GK005_DISTRACTOR_2 = {
    "Q-GK005-V1-T10-011": "There is a nice beds in my bedroom.",
    "Q-GK005-V2-T13-011": "There are three rabbit.",
    "Q-GK005-V2-T14-011": "Bear playing the violin.",
    "Q-GK005-V2-T15-011": "Rabbit is play the flute.",
    "Q-GK005-V2-T22-011": "I have science in 11:30.",
    "Q-GK005-V3-T28-011": "There are lot of tall buildings.",
    "Q-GK005-V3-T35-011": "Mountains is taller than trees.",
    "Q-GK005-V3-T36-011": "My dad is the most tallest.",
}


def records(book, sheet_name):
    rows = book[sheet_name].iter_rows(values_only=True)
    headers = [str(value or "") for value in next(rows)]
    for values in rows:
        item = dict(zip(headers, values))
        if item.get("자료ID") or item.get("문제ID"):
            yield item


def clean(value):
    return str(value or "").strip()


def main():
    questions = []
    ids = set()
    coverage = Counter()
    for source in sorted(SOURCE.glob("*.xlsx")):
        book = load_workbook(source, read_only=True, data_only=True)
        passages = {
            clean(item["지문ID"]): clean(item["영어원문"])
            for item in records(book, "학습자료")
            if item.get("자료유형") == "지문" and item.get("지문ID")
        }
        for item in records(book, "문제은행"):
            identifier = clean(item["문제ID"])
            course = clean(item["과정"])
            time = int(item["교재TIME"])
            kind = clean(item["유형"])
            prompt = clean(item["문제"])
            answer = clean(item["정답"])
            distractors = [clean(item["오답1"]), clean(item["오답2"])]
            if identifier in GK005_DISTRACTOR_2:
                distractors[1] = GK005_DISTRACTOR_2[identifier]
            if identifier in ids or not identifier or not prompt or not answer:
                raise ValueError(f"Missing or duplicate question: {identifier}")
            if kind not in ("단어", "문장", "활용영작") or not 1 <= time <= 36:
                raise ValueError(f"Unsupported type or time: {identifier}")
            if any(distractors):
                if len(set([answer, *distractors])) != 3 or not all(distractors):
                    raise ValueError(f"Invalid choices: {identifier}")
            elif kind != "활용영작" and not any(method in clean(item["채점방식"]) for method in ("문장 비교", "문장 일치")):
                raise ValueError(f"Missing choices: {identifier}")
            passage_id = clean(item["지문ID"])
            passage = passages.get(passage_id, "") if clean(item["지원상태"]) == "지문 연결 필요" else ""
            if clean(item["지원상태"]) == "지문 연결 필요" and not passage:
                raise ValueError(f"Missing passage: {identifier} ({passage_id})")
            accepted = [clean(item["허용정답표현"])] if clean(item["허용정답표현"]) not in ("", answer) else []
            questions.append({
                "id": identifier,
                "courseId": course,
                "textbookTime": time,
                "volume": clean(item["권"]),
                "kind": kind,
                "prompt": prompt,
                "answer": answer,
                "distractors": distractors if all(distractors) else [],
                "acceptedAnswers": accepted,
                "explanation": clean(item["해설"]),
                "passage": passage,
                "sourceFile": clean(item["출처파일"]),
                "sourcePage": clean(item["출처쪽수"]),
                "reviewStatus": clean(item["검수상태"]),
                "supportStatus": clean(item["지원상태"]),
            })
            ids.add(identifier)
            coverage[(course, time)] += 1
    invalid = {key: count for key, count in coverage.items() if count != 15}
    if invalid:
        raise ValueError(f"Expected exactly 15 questions per textbook TIME: {invalid}")
    OUTPUT.write_text(json.dumps(questions, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(questions)} questions across {len(coverage)} textbook TIME lessons to {OUTPUT}")
    print("Courses:", dict(sorted(Counter(course for course, _ in coverage).items())))


if __name__ == "__main__":
    main()
