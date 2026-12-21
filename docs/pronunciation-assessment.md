# 발음 평가 MVP: 로컬 확인과 운영 준비

## 현재 구현

- 학생 화면: `/student/{학생 ID}/pronunciation`. 승인된 `course-progress`가 **GK003 TIME 03**인 학생에게만 원본 샘플 지문을 표시합니다. 지문을 읽은 뒤 샘플 질문 2개에 **보기 선택 + 영어 음성 답변**을 모두 제출합니다. 브라우저 녹음은 16 kHz mono PCM WAV로 변환됩니다.
- 교사 화면: `/admin/pronunciation`. 심플 분석은 평가 직후 생성됩니다. 심층 분석은 교사가 처음 열 때 저장된 원본에서 결정적 규칙으로 생성해 캐싱합니다. 교사 승인 시각과 학생 공개 여부는 별개입니다.
- Azure 응답은 평가 레코드의 `azureRawResult`에 한 번만 저장합니다. `reports.simple`과 `reports.advanced`는 같은 레코드의 타입별 리포트입니다. `report_version`, `model_name`, `prompt_version`, `generated_at`, `teacher_approved_at`을 각각 포함합니다.
- 음성은 저장하지 않습니다. SHA-256으로 동일 녹음을 같은 평가 ID에 매핑하고, 원자적 DB 예약으로 중복 Azure 요청을 막습니다. 분석 실패는 실패 상태로 남겨 자동 재과금을 막습니다.
- 질문 답변은 평가 레코드의 `answers`에 보기 정오, 음성 자동 전사, 제출 시각을 저장합니다. 질문별 음성은 Azure STT를 별도로 1회 호출하며 발음 점수나 독해 점수로 취급하지 않습니다. 같은 녹음을 다시 제출하면 캐시된 답변을 반환합니다. 서버 인스턴스가 여러 개일 때 동시에 같은 질문을 제출하는 상황까지 원자적으로 막으려면 추가 DB 잠금이 필요합니다.
- 지문, IPA 기준 표기 및 mock 결과는 샘플이며 실제 GK003 교재 내용이 아닙니다. `LMS_MOCK_MODE=1`인 비운영 환경에서만 mock 분석이 활성화됩니다.

## 로컬 미리보기

현재 저장소에 환경 변수나 인증 키를 추가하지 않고 아래처럼 **터미널 프로세스에만** 테스트 값을 전달합니다.

```sh
cd '/Users/leedanny/Documents/ChatGPT/공터 수업 자료 - DX/gongter-lms'
LMS_MOCK_MODE=1 PRACTICE_SIGNING_SECRET=local-test-secret-with-more-than-thirty-two-characters LMS_ADMIN_PIN=9999 npm run dev -- --webpack --port 3110
```

브라우저에서 `/student`의 mock 김철수 계정(`1234`)으로 로그인해 `/student/student-001/pronunciation`을 엽니다. 교사는 `/admin/pronunciation`에서 위 터미널의 테스트 관리자 PIN(`9999`)으로 로그인합니다. mock 결과는 `.local/pronunciation-assessments.json`에 저장되며 Git에서 제외됩니다.

실제 Azure 분석에는 서버 환경 변수 `AZURE_SPEECH_ENDPOINT`(HTTPS `*.cognitiveservices.azure.com`), `AZURE_SPEECH_KEY`, `SUPABASE_URL`, `PRONUNCIATION_DB_KEY`(서버 전용 service role), `PRACTICE_SIGNING_SECRET`가 필요합니다. OpenAI는 이 버전에서 호출하지 않습니다. 실제 키를 브라우저나 Git에 두지 마세요.

## DB 변경 제안 (미적용)

`docs/pronunciation-assessment-migration.sql`은 새 `pronunciation_assessments` 테이블 한 개와 학생/시간 인덱스, RLS를 정의합니다. 기존 LMS 테이블과 `tests`, 출석, 보상 데이터는 수정하지 않습니다. 운영 DB 적용과 배포는 별도 승인이 필요합니다. 기존 `PronunciationReports` 테이블은 이 소스에 없었습니다.

## 검사

```sh
node scripts/test-pronunciation-reports.mjs
python3 scripts/test-pronunciation-api.py   # 위 로컬 서버 실행 중
./node_modules/.bin/tsc --noEmit
```

수동 확인: 학생 로그인 → 지문 읽기 녹음(1~24초) → 질문 1에서 보기 선택·음성 답변 → 질문 2에서도 반복 → MOCK 표시와 심플 리포트 → 교사 로그인 → 두 질문의 보기 정오·전사 확인 → 심층 분석 → 다시 열어 생성 시각 동일 확인 → 교사 승인 → 학생 공개 선택 → 학생 화면에 심층 탭 표시. 다른 학생·익명 요청의 평가·답변 접근 차단도 확인합니다.

## 현재 한계

- 실제 Azure 음성 호출과 실제 학생 데이터에 대한 운영 검증은 아직 하지 않았습니다.
- Azure REST 단문 평가 한도에 맞춰 25초 이하로 제한합니다. 긴 지문은 Speech SDK의 연속 평가가 필요합니다.
- Azure가 직접 제공하지 않는 문장 점수와 WPM/WCPM은 명시된 공터 자체 지표입니다. 반복·자기 수정, 해독 능력, 인지·학습장애 등은 녹음만으로 판정하지 않습니다.
- 실제 교재 지문과 승인된 IPA 사전을 받으면 샘플을 교체해야 합니다. 현재 샘플 외 단어의 IPA는 미평가로 표시합니다.
