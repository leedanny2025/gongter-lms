"""Build the textbook-time quiz bank from the GPT project workbooks.

Run from the repository root: python3 scripts/import-textbook-quizzes.py
"""

from __future__ import annotations

import json
import re
from collections import Counter
from pathlib import Path

from openpyxl import load_workbook


ROOT = Path(__file__).resolve().parents[1]
SOURCE = ROOT / "data" / "textbook-source"
OUTPUT = ROOT / "src" / "lib" / "textbook-quiz-bank.json"
GR_DEFINITIONS = json.loads((SOURCE / "gr-english-definitions.json").read_text(encoding="utf-8"))

TERM = re.compile(r'["“‘\']([^"”’\']+)["”’\']')
VERBS = set("am is are was were have has had can will do does did like likes go goes play plays take takes want wants need needs live lives work works study studies eat eats make makes see sees use uses get gets swim swims run runs walk walks read reads write writes look looks love loves feel feels sit sits stand stands put puts say says tell tells come comes help helps visit visits know knows think thinks draw draws give gives show shows find finds call calls fly flies drink drinks wear wears meet meets buy buys enjoy enjoys sing sings dance dances watch watches speak speaks learn learns ride rides listen listens become becomes clean cleans wash washes jump jumps open opens close closes start starts turn turns happen happens throws catches".split())
IMPERATIVES = set("wear stand put open close run jump look listen take give make draw write read go come stop push pull wash clean stretch speak".split())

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


def word_in_prompt(prompt):
    match = TERM.search(prompt)
    return match.group(1) if match else ""


def context_clue(passage, word):
    if not passage or not word:
        return ""
    pattern = re.compile(r"(?<![A-Za-z])" + re.escape(word) + r"(?![A-Za-z])", re.IGNORECASE)
    for sentence in re.split(r"(?<=[.!?])\s+", passage.replace("\n", " ")):
        if len(sentence) <= 160 and pattern.search(sentence):
            return pattern.sub("_____", sentence, count=1)
    return ""


def story_sentences(passage):
    return list(dict.fromkeys(sentence.strip() for sentence in re.split(r"(?<=[.!?])\s+", passage.replace("\n", " "))
                              if 3 <= len(sentence.split()) <= 25 and len(sentence) <= 170))


def add_story_order(items, passage):
    sentences = story_sentences(passage)
    if len(sentences) < 4:
        return
    candidates = [item for item in items if item["kind"] == "문장" and not item["passage"]
                  and not item["prompt"].startswith("🧱 문장 탐정")]
    if not candidates:
        return
    start = (items[0]["textbookTime"] - 1) % (len(sentences) - 3)
    before, answer = sentences[start:start + 2]
    others = [sentence for sentence in sentences if sentence not in (before, answer)]
    target = candidates[0]
    target.update(prompt=(f"🔎 Story order · What happens right after “{before}”?" if items[0]["courseId"].startswith("GR")
                          else f"🔎 이야기 순서 · “{before}” 다음에 나오는 문장은?"),
                  answer=answer, distractors=others[:2], acceptedAnswers=[], passage=passage,
                  explanation=f"교재 지문에서 “{before}” 바로 뒤에 “{answer}”가 나옵니다.")


def low_quality_choice(value):
    return (value.startswith("Incorrect:") or value.startswith("지문에 없는")
            or value.startswith("원문의 의미와 다른") or value.startswith("문장 구조 없음")
            or value.startswith("등장 단어 하나만") or value.startswith("지문의 핵심 표현과 반대")
            or value.startswith("시제와 관계없는 임의")
            or value.endswith(" not") or value.startswith("Do "))


def repair_placeholder_choices(items, translations, themes, sentences):
    current_passage = " ".join(item["passage"] for item in items if item["passage"])
    for item in items:
        if not item["distractors"] or not any(low_quality_choice(choice) for choice in item["distractors"]):
            continue
        answer = item["answer"]
        if "중심 내용" in item["prompt"]:
            pool = themes
        elif re.search(r"[가-힣]", answer):
            pool = translations
        else:
            pool = sentences
        options = [choice for choice in item["distractors"] if not low_quality_choice(choice) and choice != answer]
        for choice in pool:
            if choice != answer and choice not in options and choice not in current_passage:
                options.append(choice)
            if len(options) == 2:
                break
        if len(options) < 2:
            raise ValueError(f"Could not repair source choices: {item['id']}")
        item["distractors"] = options[:2]


def ground_story_statements(items, sentence_pool):
    if items[0]["courseId"] != "GK004":
        return
    for item in items:
        if not item["passage"] or "지문 내용과 일치" not in item["prompt"]:
            continue
        evidence = story_sentences(item["passage"])
        if not evidence:
            continue
        answer = evidence[(items[0]["textbookTime"] - 1) % len(evidence)]
        alternatives = [sentence for sentence in sentence_pool
                        if sentence != answer and sentence not in item["passage"]]
        alternatives = list(dict.fromkeys(alternatives))
        if len(alternatives) < 2:
            continue
        item.update(prompt="🔎 이야기 단서 · 지문에 실제로 나오는 문장은?",
                    answer=answer, distractors=alternatives[:2], acceptedAnswers=[],
                    explanation=f"지문에 “{answer}”가 그대로 나옵니다.")


def sentence_parts(answer):
    sentence = answer.strip('“”" ').replace("’", "'")
    sentence = re.sub(r"^(It|I|He|She|We|They)'(s|m|re|ve)\b", lambda m: {
        "s": f"{m[1]} is", "m": f"{m[1]} am", "re": f"{m[1]} are", "ve": f"{m[1]} have"
    }[m[2]], sentence)
    question = re.fullmatch(r"(Can|Could|Will)\s+(I|you|he|she|we|they)\s+([A-Za-z]+)\s+(.+)\?", sentence)
    if question:
        _, subject, action, rest = question.groups()
        return sentence, subject, action, rest
    for fragment in sentence.split(". "):
        candidate = fragment.rstrip(".") + "."
        if len(candidate.split()) > 11 or any(mark in candidate for mark in ("+", "~", "?", "!", "/")):
            continue
        words = candidate[:-1].split()
        if len(words) < 3:
            continue
        if words[0].lower() == "and":
            continue
        if len(words) > 3 and words[1].lower() in ("can't", "cannot", "won't", "don't", "doesn't", "didn't") and words[2].lower() in VERBS:
            subject, verb, rest = words[0], " ".join(words[1:3]), " ".join(words[3:])
        elif words[0].lower() == "don't" and words[1].lower() in IMPERATIVES:
            subject, verb, rest = "(You)", "don't " + words[1], " ".join(words[2:])
        elif words[0].lower() == "let's":
            continue
        elif words[0].lower() in IMPERATIVES:
            subject, verb, rest = "(You)", words[0], " ".join(words[1:])
        else:
            verb_at = next((i for i, word in enumerate(words[1:4], 1) if word.lower() in VERBS), None)
            if verb_at is None:
                continue
            subject, verb, rest = " ".join(words[:verb_at]), words[verb_at], " ".join(words[verb_at + 1:])
            if subject.split()[0].lower() in ("now", "today", "then", "there", "here"):
                continue
            if verb.lower() in ("am", "is", "are", "was", "were", "can", "will") and len(words) > verb_at + 2:
                next_word = words[verb_at + 1]
                if next_word.endswith("ing") or verb.lower() in ("can", "will"):
                    verb, rest = f"{verb} {next_word}", " ".join(words[verb_at + 2:])
        if rest:
            return candidate, subject, verb, rest
    return None


def enrich_lesson(items, passage):
    course = items[0]["courseId"]
    if course.startswith("GR"):
        lesson_words = [word_in_prompt(item["prompt"]) for item in items if item["kind"] == "단어"]
        lesson_words = list(dict.fromkeys(word for word in lesson_words if word))
        word_number = 0
        for item in items:
            if item["kind"] == "단어":
                word = word_in_prompt(item["prompt"])
                if word:
                    word_number += 1
                    definition = GR_DEFINITIONS.get(word)
                    if not definition:
                        raise ValueError(f"Missing English definition: {word}")
                    alternatives = [other for other in lesson_words if other != word]
                    if len(alternatives) < 2:
                        raise ValueError(f"Not enough English choices: {item['id']}")
                    previous_meaning = item["answer"]
                    context = context_clue(passage, word) if word_number > 2 else ""
                    prompt = (f"🔤 Level 2 · Story sentence: {context} Which word fits?" if context
                              else f"🧩 Level 1 · Which word means “{definition}”?")
                    item.update(prompt=prompt, answer=word,
                                distractors=alternatives[:2],
                                explanation=f"{word} — {definition} ({previous_meaning}). {item['explanation']}")
                else:
                    item["prompt"] = "🔤 Story word · " + item["prompt"]
            elif item["passage"]:
                item["prompt"] = "🔎 Story clue · " + item["prompt"]
            elif item["kind"] == "활용영작":
                item["prompt"] = "✍️ Tell the story · " + item["prompt"]
            else:
                item["prompt"] = "📖 Story sentence · " + item["prompt"]
        return

    # A short, unambiguous source sentence supports explicit subject/verb practice.
    structures = [parts for item in items if item["kind"] != "단어"
                  for parts in [sentence_parts(item["answer"])] if parts]
    if not structures and course == "GK005" and items[0]["textbookTime"] == 10:
        # The source uses an existential sentence. A faithful rephrasing gives
        # beginners a clear subject + verb example without teaching a disputed
        # analysis of "there" as the subject.
        structures = [("A nice bed is in my bedroom.", "A nice bed", "is", "in my bedroom")]
    if structures:
        sentence, subject, verb, rest = structures[0]
        candidates = [item for item in items if item["kind"] == "문장" and not item["passage"]]
        def replacement_priority(item):
            prompt = item["prompt"]
            return (0 if any(word in prompt for word in ("문장 구조", "문법", "올바른 문장", "배열", "be동사")) else 1,
                    0 if not item["distractors"] else 1, item["id"])
        candidates.sort(key=replacement_priority)
        if len(candidates) >= 2:
            selected = sorted(candidates[:2], key=items.index)
            for target, focus, answer, choices in (
                (selected[0], "주어", subject, [verb, rest]),
                (selected[1], "동사", verb, [subject, rest]),
            ):
                label = ("본동사" if sentence.endswith("?") else "동사(동사구)") if focus == "동사" else "주어"
                note = " 괄호 속 주어는 명령문에서 생략됩니다." if subject == "(You)" else ""
                if sentence.endswith("?"):
                    note = " 의문문에서는 조동사가 주어 앞에 오고 본동사는 주어 뒤에 옵니다."
                target.update(prompt=f"🧱 문장 탐정 · “{sentence}”에서 {label}는 무엇일까요?",
                              answer=answer, distractors=choices,
                              explanation=f"{sentence} → 주어 {subject} + {label} {verb} + 나머지 {rest}.{note} 교재 문장을 바탕으로 만든 연습입니다.")
    lesson_words = list(dict.fromkeys(word_in_prompt(item["prompt"]) for item in items if item["kind"] == "단어" and word_in_prompt(item["prompt"])))
    word_number = 0
    for item in items:
        if item["prompt"].startswith("🧱"):
            continue
        if item["kind"] == "단어":
            word = word_in_prompt(item["prompt"])
            if word:
                word_number += 1
            context = context_clue(passage, word) if word_number > 2 else ""
            alternatives = [other for other in lesson_words if other != word]
            if context and len(alternatives) >= 2:
                previous_meaning = item["answer"]
                item.update(prompt=f"🔤 2단계 · 이야기 속 빈칸: {context}", answer=word,
                            distractors=alternatives[:2],
                            explanation=f"{word} = {previous_meaning}. 교재 이야기의 문장에 어울리는 낱말을 골라요. {item['explanation']}")
            elif word:
                item["prompt"] = "🌱 1단계 · 단어 뜻 찾기: " + item["prompt"]
            else:
                item["prompt"] = "🔤 2단계 · 문장 속 단어: " + item["prompt"]
        elif item["passage"]:
            item["prompt"] = "🔎 이야기 단서 · " + item["prompt"]
        elif item["kind"] == "활용영작":
            item["prompt"] = "✍️ 내가 말해 보기 · " + item["prompt"]
        else:
            item["prompt"] = "🧱 문장 만들기 · " + item["prompt"]


def main():
    questions = []
    ids = set()
    coverage = Counter()
    all_lesson_passages = {}
    all_lesson_translations = {}
    for source in sorted(SOURCE.glob("*.xlsx")):
        book = load_workbook(source, read_only=True, data_only=True)
        materials = list(records(book, "학습자료"))
        passages = {
            clean(item["지문ID"]): clean(item["영어원문"])
            for item in materials
            if item.get("자료유형") == "지문" and item.get("지문ID")
        }
        all_lesson_passages.update({
            (clean(item["과정"]), int(item["교재TIME"])): clean(item["영어원문"])
            for item in materials
            if item.get("자료유형") == "지문" and item.get("교재TIME")
        })
        for material in materials:
            if material.get("자료유형") == "문장" and material.get("교재TIME"):
                key = (clean(material["과정"]), int(material["교재TIME"]))
                meaning = clean(material.get("뜻·해석"))
                if meaning:
                    all_lesson_translations.setdefault(key, []).append(meaning)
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
    lessons = {}
    for item in questions:
        lessons.setdefault((item["courseId"], item["textbookTime"]), []).append(item)
    course_themes = {}
    course_sentences = {}
    for item in questions:
        if "중심 내용" in item["prompt"]:
            course_themes.setdefault(item["courseId"], []).append(item["answer"])
        if item["kind"] == "문장" and sentence_parts(item["answer"]):
            course_sentences.setdefault(item["courseId"], []).append(item["answer"])
    for (course, time), lesson in lessons.items():
        story_time = (time - 1) // 4 * 4 + 1 if course == "GR103" else time
        passage = all_lesson_passages.get((course, time), "") or all_lesson_passages.get((course, story_time), "")
        enrich_lesson(lesson, passage)
        add_story_order(lesson, passage)
        ground_story_statements(lesson, course_sentences.get(course, []))
        repair_placeholder_choices(lesson, all_lesson_translations.get((course, time), []),
                                   course_themes.get(course, []), course_sentences.get(course, []))
    for item in questions:
        choices = [item["answer"], *item["distractors"]]
        if item["distractors"] and (len(set(choices)) != 3 or not all(choices)):
            raise ValueError(f"Invalid enriched choices: {item['id']}")
    OUTPUT.write_text(json.dumps(questions, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"Wrote {len(questions)} questions across {len(coverage)} textbook TIME lessons to {OUTPUT}")
    print("Courses:", dict(sorted(Counter(course for course, _ in coverage).items())))


if __name__ == "__main__":
    main()
