# 공터 교재 퀴즈 원본

GPT 프로젝트 `공터 교재 정리`에서 만든 문제은행 엑셀 원본입니다. `python3 scripts/import-textbook-quizzes.py`로 `src/lib/textbook-quiz-bank.json`을 다시 생성합니다.

| 파일 | 과정 | 교재 범위 | 문항 |
| --- | --- | --- | ---: |
| GK003_GR101_Vol1.xlsx | GK003, GR101 | 각 Vol.1 · 교재 TIME 1–12 | 360 |
| GK004_Vol1-3.xlsx | GK004 | Vol.1–3 · 교재 TIME 1–36 | 540 |
| GK005_Vol1-3.xlsx | GK005 | Vol.1–3 · 교재 TIME 1–36 | 540 |
| GR103_Vol1-3.xlsx | GR103 | Vol.1–3 · 교재 TIME 1–36 | 540 |

원본의 `사이트TIME`은 모두 `확인 필요`입니다. 이 문제은행은 **교재 TIME**으로 제공하며 컴퓨터 진도 TIME으로 자동 변환하지 않습니다. GPT 프로젝트에 아직 문제은행 엑셀이 없는 과정·권은 이 묶음에 포함되지 않습니다.

GK005 재생성 파일은 객관식 8문항에서 두 오답 보기가 중복됩니다. 원본은 그대로 보존하고 변환 스크립트에서 해당 8문항의 두 번째 오답만 서로 다른 문법 오류 보기로 고칩니다.

학생 화면에 열리는 교재는 **GK003 Vol.1~3**, GK004 Vol.1~3, GK005 Vol.1~3, GR101 Vol.1, GR103 Vol.1~3입니다. GK003 Vol.2~3(TIME 13~36)은 별도로 확보한 `GK003 Unit·Time별 학습 정리`의 단원·쪽수·어휘·문장·문법을 근거로 새로 작성했습니다. 말하기 장면과 일부 영어 지문은 교재의 표현과 줄거리를 토대로 만든 복습용 문장입니다. 새 문항은 `src/lib/practice-bridge/gk003-volumes.ts`에서 유지합니다.

첨부된 `공터_미등록교재_TIME별_단어_문장_핵심문법.xlsx`의 ‘교재 텍스트 추출’, ‘기존 정리본’, ‘본문 대조’ 자료에서 추가 퀴즈를 만들었습니다. 지금은 원본 PDF와 대조한 `공터_41권_원본대조_수정본_CSV`(2027-01-01)를 사용하며, `python3 scripts/import-textbook-study.py /path/to/folder`로 문법 과정의 입력 자료를 갱신합니다. `학습사용판정`이 보류·확인 필요인 행은 퀴즈에 넣지 않습니다. GR101 TIME 13·25와 GR102 TIME 01은 대조된 내용을 근거로 새 복습 지문과 연습문제를 만들었습니다. 기존 GR104 Vol.1 TIME 01~04는 유지합니다.

`공터_54권_단계별_원본대조_수정본`(PK·GK·GR·Basic·Intermediate 엑셀 5개)에서는 `python3 scripts/add-textbook-lessons.py /path/to/folder`로 기존 퀴즈가 없던 369개 TIME을 추가합니다(`src/lib/practice-bridge/workbook/more-lessons.json`). 검토 상태가 보류·재확인인 행은 쓰지 않고, 대조된 단어나 문장이 하나도 없는 TIME은 열지 않습니다. 엑셀에 비어 있는 뜻·해석과 모자란 복습 문장은 교재 원문이 아니라 새로 쓴 것으로, `study-cues-*.txt`에 모아 두었습니다. 고칠 때는 이 파일을 고치고 스크립트를 다시 실행합니다. GR102·GR104의 모자란 문장은 같은 지문을 다루는 Intermediate 2·4의 같은 TIME에서 가져옵니다.

GK001~GK005와 GR101~GR104의 단어·뜻·문장·해석은 `GK001-GR104_단어_문장_문법_정리.xlsx`(2027-01-02)를 그대로 따릅니다. `python3 scripts/import-glossary-lessons.py <GK/GR 파일> <Grammar & Writing 파일>`로 `src/lib/practice-bridge/workbook/glossary-lessons.json`을 다시 만들며, 이 자료가 위의 다른 자료보다 우선합니다. 여러 TIME이 한 면을 함께 쓰면 단어와 문장을 나누어 먼저 냅니다. 단어 목록이 없는 GR의 단원 마지막 TIME(4, 8, 12…)은 같은 단원의 앞 세 TIME을 복습합니다. 문법 시트는 쓰지 않습니다.

Basic 1~3, Intermediate 1~4, Advanced 1~4의 단어·뜻·문장·해석은 `Grammar_Writing_단어_문장_문법_정리.xlsx`(2027-01-02)를 그대로 따르며, 같은 스크립트가 같은 JSON에 넣습니다. 단원 공통 단어는 그 단원의 네 TIME에 나누어 먼저 내고, 단어나 문장이 없는 TIME은 같은 단원의 다른 TIME 것을 씁니다. 해석에는 출판사 공식 해석이 아니라 직접 번역한 문장도 있습니다.

반복 연습(`src/lib/practice-bridge/repeat-lesson.ts`)은 위 교재 자료의 단어와 문장만 쓰며, 수준이 비슷한 교재끼리(`repeat-courses.ts`) 같은 TIME을 함께 냅니다.

OCR 후보, 목차만 있는 TIME, 정답을 뒷받침하는 어휘·문장 자료가 부족한 TIME은 퀴즈 등록에서 제외했습니다.

학생에게 교재 TIME마다 **20문항**을 제공합니다. 기존 과정은 문제은행 15문항과 복습 5문항을 사용하고, Basic·Intermediate는 검수 가능한 어휘와 문장 자료에서 20문항을 만듭니다. GK005에서 이야기 지문이 없는 TIME은 이야기 내용을 임의로 만들지 않고 문장 구조·활용 문제로 구성합니다. 관리자 화면에서 과정별 네 단계(각 5문항)의 난이도를 저장할 수 있으며, 다음 퀴즈 시작부터 적용됩니다. 교재 퀴즈는 LMS 안에서 열립니다.
