import type { AdvancedReport, Assessment, PracticeDay, ReportItem, SentenceEvidence, SimpleReport, WordEvidence } from './types';

const referenceIpa: Record<string, string> = { it:'ɪt', is:'ɪz', sunny:'ˈsʌni', today:'təˈdeɪ', i:'aɪ', can:'kæn', see:'siː', a:'ə', red:'rɛd', bird:'bɝːd', in:'ɪn', the:'ðə', tree:'triː', we:'wiː', play:'pleɪ', outside:'ˌaʊtˈsaɪd' };
const clean = (value: string) => value.toLowerCase().replace(/[^a-z']/g, '');
const number = (value: unknown): number | null => typeof value === 'number' && Number.isFinite(value) ? Math.round(value) : null;
const observed = (label: string, detail: string, basis: string): ReportItem => ({ label, detail, evidence: 'Observed', basis });
const unmeasured = (label: string, detail: string): ReportItem => ({ label, detail, evidence: 'Needs Verification' });
const hypothesis = (label: string, detail: string, basis: string): ReportItem => ({ label, detail, evidence: 'Hypothesis', basis });

type RawWord = { Word?: string; Offset?: number; Duration?: number; AccuracyScore?: number; ErrorType?: string; PronunciationAssessment?: { AccuracyScore?: number; ErrorType?: string }; Phonemes?: { Phoneme?: string; AccuracyScore?: number; PronunciationAssessment?: { AccuracyScore?: number } }[] };
type RawResult = { NBest?: { PronunciationAssessment?: Record<string, number>; Words?: RawWord[] }[] };

export function extractEvidence(raw: unknown) {
  const best = (raw as RawResult | null)?.NBest?.[0];
  const scores = best?.PronunciationAssessment || {};
  const words: WordEvidence[] = (best?.Words || []).filter(word => typeof word.Word === 'string').map(word => ({
    word: word.Word!, ipa: referenceIpa[clean(word.Word!)] || null,
    accuracy: number(word.PronunciationAssessment?.AccuracyScore ?? word.AccuracyScore),
    errorType: word.PronunciationAssessment?.ErrorType || word.ErrorType || 'Unknown',
    startMs: number(typeof word.Offset === 'number' ? word.Offset / 10000 : null),
    durationMs: number(typeof word.Duration === 'number' ? word.Duration / 10000 : null),
    phonemes: (word.Phonemes || []).filter(p => !!p.Phoneme).map(p => ({ ipa: p.Phoneme!, accuracy: number(p.PronunciationAssessment?.AccuracyScore ?? p.AccuracyScore) })),
  }));
  return { scores: { overall: number(scores.PronScore), accuracy: number(scores.AccuracyScore), fluency: number(scores.FluencyScore), completeness: number(scores.CompletenessScore), prosody: number(scores.ProsodyScore) }, words };
}

function sentences(text: string, words: WordEvidence[]): SentenceEvidence[] {
  const originals = text.match(/[^.!?]+[.!?]?/g)?.map(s => s.trim()).filter(Boolean) || [];
  let cursor = 0;
  return originals.map(original => {
    const expected = original.match(/[A-Za-z']+/g) || [];
    const aligned = words.slice(cursor, cursor + expected.length);
    cursor += expected.length;
    if (aligned.length !== expected.length || aligned.some((word, i) => clean(word.word) !== clean(expected[i])) || aligned.some(word => word.accuracy === null))
      return { text: original, words: aligned, score: null, problemWords: [], pauses: [], practice: original, basis: '단어 정렬 또는 점수 부족으로 미평가' };
    const problemWords = aligned.filter(word => (word.accuracy ?? 100) < 70 || !['None','Unknown'].includes(word.errorType)).map(word => word.word);
    const pauses: string[] = [];
    for (let i = 1; i < aligned.length; i++) {
      const prev = aligned[i-1], next = aligned[i];
      if (prev.startMs !== null && prev.durationMs !== null && next.startMs !== null && next.startMs - prev.startMs - prev.durationMs > 600)
        pauses.push(`${prev.word} / ${next.word}`);
    }
    const score = Math.round(aligned.reduce((sum, word) => sum + (word.accuracy || 0), 0) / aligned.length);
    return { text: original, words: aligned, score, problemWords, pauses, practice: original.replace(/,\s*/g, ', / ').replace(/\s+(and|but|in|outside)\s+/gi, ' / $1 '), basis: `공터 자체 지표: Azure 단어 정확도 ${aligned.length}개 평균; 멈춤은 단어 시각 간격 600ms 초과` };
  });
}

function correction(word: WordEvidence) {
  const phoneme = [...word.phonemes].filter(p => p.accuracy !== null && p.ipa.length <= 3).sort((a,b) => (a.accuracy || 0) - (b.accuracy || 0))[0];
  return phoneme ? `/${phoneme.ipa}/ 소리를 듣고 입 모양을 확인한 뒤 단어와 문장으로 연결하세요.` : '모범 발음을 듣고 첫소리·끝소리를 비교한 뒤 문장으로 연결하세요.';
}

function practice(top: SimpleReport['topWords'], sentence: SentenceEvidence, repeated: boolean): PracticeDay[] {
  const phoneme = top[0]?.phonemes.filter(p => p.accuracy !== null && p.ipa.length <= 3).sort((a,b) => (a.accuracy || 0)-(b.accuracy || 0))[0]?.ipa;
  const words = (phoneme ? top.filter(w=>w.phonemes.some(p=>p.ipa===phoneme)) : top.slice(0,3)).slice(0,3).map(w=>w.word);
  const level = repeated ? '지난 평가에도 반복된 오류이므로 교사 모델링과 느린 속도 비교를 추가하세요. ' : '';
  return [
    {day:1,stage:1,goal:`${level}목표 음소 ${phoneme ? `/${phoneme}/` : '첫소리·끝소리'} 구별 및 발음`,words,sentence:'음소를 듣고 같은 소리 고르기',repetitions:6,completion:'6회 중 5회 이상 구별하고 교사 또는 모범 음성과 비교'},
    {day:2,stage:2,goal:'목표 음소가 포함된 단어 발음',words,sentence:'단어를 천천히 읽고 녹음 비교',repetitions:5,completion:'각 단어 5회 중 4회 이상 또렷하게 발음'},
    {day:3,stage:3,goal:'단어가 포함된 구절 읽기',words,sentence:sentence.practice,repetitions:4,completion:'끊어 읽을 구간을 지키며 4회 중 3회 성공'},
    {day:4,stage:3,goal:'문장 전체 읽기',words,sentence:sentence.text,repetitions:4,completion:'문제 단어와 의미 단위 연결을 4회 중 3회 유지'},
    {day:5,stage:4,goal:'전체 지문 재녹음 및 이전 녹음과 비교',words,sentence:'평가 지문 전체',repetitions:2,completion:'2회 녹음 후 문제 단어 점수와 멈춤 위치를 비교'},
  ];
}

export function makeSimple(assessment: Assessment, previous?: Assessment | null): SimpleReport {
  const { scores, words } = extractEvidence(assessment.azureRawResult);
  const ranked = words.filter(w => w.accuracy !== null && (w.accuracy < 70 || !['None','Unknown'].includes(w.errorType)))
    .sort((a,b) => (a.accuracy ?? 100)-(b.accuracy ?? 100)).slice(0,5);
  const topWords = ranked.map(word => ({...word, correction: correction(word), basis:`Azure 단어 정확도 ${word.accuracy}점 · 오류 유형 ${word.errorType}`}));
  const topSentences = sentences(assessment.passageText, words).filter(s => s.score !== null && (s.problemWords.length > 0 || s.pauses.length > 0))
    .sort((a,b) => (a.score ?? 100)-(b.score ?? 100)).slice(0,3);
  const weaknesses: ReportItem[] = [];
  if (topWords.length) weaknesses.push(observed('낮은 단어 정확도', topWords.slice(0,3).map(w=>w.word).join(', '), topWords.slice(0,3).map(w=>w.basis).join('; ')));
  if (topSentences.some(s=>s.pauses.length)) weaknesses.push(observed('문장 중 멈춤', topSentences.flatMap(s=>s.pauses).join(', '), '단어 시각 간격 600ms 초과'));
  if (scores.fluency !== null && scores.fluency < 75) weaknesses.push(observed('유창성', `${scores.fluency}점`, 'Azure FluencyScore'));
  while (weaknesses.length < 3) weaknesses.push(unmeasured(`추가 약점 ${weaknesses.length+1}`, '충분한 관찰 근거가 없어 미평가'));
  const priorWords = previous ? extractEvidence(previous.azureRawResult).words.filter(w=>w.accuracy !== null && w.accuracy < 70).map(w=>clean(w.word)) : [];
  const repeated = topWords.some(w=>priorWords.includes(clean(w.word)));
  return { studentName:assessment.studentName,courseId:assessment.courseId,volume:assessment.volume,time:assessment.time,assessedAt:assessment.assessedAt,passageTitle:assessment.passageTitle,
    score:scores.overall,summary:scores.overall === null ? '종합 점수 미평가' : scores.overall >= 85 ? '전반적으로 안정적입니다.' : '확인된 단어 오류부터 짧게 교정해 보세요.',
    topWords,topSentences,weaknesses:weaknesses.slice(0,3),practiceDays:practice(topWords,topSentences[0] || {text:assessment.passageText,practice:assessment.passageText,words:[],score:null,problemWords:[],pauses:[],basis:'전체 지문'},repeated),
    reevaluationGoal:topWords.length ? `5일 후 동일 지문 재녹음: ${topWords[0].word} 정확도 ${Math.min(90,(topWords[0].accuracy || 0)+15)}점 이상, 전체 점수 ${Math.min(90,(scores.overall || 0)+8)}점 이상` : '5일 후 동일 지문 재녹음으로 안정성 확인',source:assessment.source };
}

export function makeAdvanced(assessment: Assessment, previous?: Assessment | null): AdvancedReport {
  const simple = makeSimple(assessment,previous);
  const {scores,words} = extractEvidence(assessment.azureRawResult);
  const areas = Object.entries({정확도:scores.accuracy,유창성:scores.fluency,완성도:scores.completeness,운율:scores.prosody}).map(([label,value])=>value === null ? unmeasured(label,'Azure 점수 없음') : observed(label,`${value}점`,'Azure PronunciationAssessment'));
  const lowPhonemes = words.flatMap(w=>w.phonemes.map(p=>({word:w.word,...p}))).filter(p=>p.accuracy !== null && p.accuracy < 70 && p.ipa.length <= 3).sort((a,b)=>(a.accuracy || 0)-(b.accuracy || 0));
  const phonemeCounts=new Map<string,number>();for(const p of lowPhonemes)phonemeCounts.set(p.ipa,(phonemeCounts.get(p.ipa)||0)+1);
  const phonemes = lowPhonemes.length ? lowPhonemes.slice(0,8).map(p=>observed(`/${p.ipa}/`,`${p.word}에서 ${p.accuracy}점${(phonemeCounts.get(p.ipa)||0)>1?' · 여러 단어에서 반복':''}`,'Azure phoneme accuracy')) : [unmeasured('음소별 오류','개별 음소 점수 부족')];
  const vowelChars=/[aeiouɑæɛəɪʊʌɝɜɔɒɐ]/;
  const consonantLow=lowPhonemes.filter(p=>!vowelChars.test(p.ipa));const vowelLow=lowPhonemes.filter(p=>vowelChars.test(p.ipa));
  const categories=[consonantLow.length?observed('자음',consonantLow.slice(0,4).map(p=>`/${p.ipa}/ ${p.word} ${p.accuracy}점`).join(', '),'Azure 개별 음소 점수'):unmeasured('자음','낮은 자음 점수 없음'),
    vowelLow.length?observed('모음',vowelLow.slice(0,4).map(p=>`/${p.ipa}/ ${p.word} ${p.accuracy}점`).join(', '),'Azure 개별 음소 점수'):unmeasured('모음','낮은 모음 점수 없음'),
    unmeasured('자음군','개별 음소 점수만으로 자음군 오류를 단정할 수 없음'),unmeasured('음절','음절별 분절 평가 없음'),unmeasured('강세','단어 강세 위치의 직접 평가 없음')];
  const timed = words.filter(w=>w.startMs !== null && w.durationMs !== null);
  const duration = timed.length >= 2 ? ((timed[timed.length-1].startMs! + timed[timed.length-1].durationMs!) - timed[0].startMs!) / 60000 : 0;
  const wpm = duration > 0 ? Math.round(timed.length/duration) : null;
  const wcpm = duration > 0 ? Math.round(timed.filter(w=>w.accuracy !== null && w.accuracy >= 70 && w.errorType === 'None').length/duration) : null;
  const fluency = [wpm === null ? unmeasured('WPM/WCPM','단어 시각 정보 부족') : observed('WPM/WCPM',`${wpm}/${wcpm} · 내부 기준: 70점 이상이며 오류 유형 None인 단어를 correct로 계산`,'Azure 단어 시각·단어별 정확도 기반 공터 자체 지표'),
    ...simple.topSentences.flatMap(s=>s.pauses.map(p=>observed('멈춤',p,'단어 간격 600ms 초과'))),
    unmeasured('반복·자기 수정','이 REST 결과만으로 반복·자기 수정을 신뢰성 있게 판정할 수 없습니다.'),
    unmeasured('의미 단위 연결','멈춤 위치는 측정하지만 의미 단위와의 적절성은 교사 청취로 확인해야 합니다.')];
  const strengths = words.filter(w=>w.accuracy !== null && w.accuracy >= 85 && w.errorType === 'None').sort((a,b)=>(b.accuracy || 0)-(a.accuracy || 0)).slice(0,3).map(w=>observed(w.word,`${w.accuracy}점`,'Azure 단어 정확도'));
  while(strengths.length<3) strengths.push(unmeasured('추가 강점','측정 근거 부족'));
  const priorScore = previous ? extractEvidence(previous.azureRawResult).scores.overall : null;
  return {simple,areas,phonemes,
    consonantsVowelsClustersStress:categories,
    decoding:[observed('낭독 단어 정확도 관찰',`${words.filter(w=>w.accuracy !== null&&w.accuracy>=70).length}/${words.filter(w=>w.accuracy!==null).length}개 단어 70점 이상`,'Azure 단어 정확도; 해독 능력 판정은 아님'),unmeasured('해독·읽기 자동화','낭독 음성만으로 해독 능력이나 자동화를 확정할 수 없습니다.')],fluency,
    prosody:scores.prosody === null ? [unmeasured('문장 운율','Azure ProsodyScore 없음')] : [observed('지문 전체 운율',`${scores.prosody}점`,'Azure ProsodyScore (en-US)'),unmeasured('문장별 운율','문장별 직접 점수 없음. 교사 청취 필요')],
    strengths,weaknesses:simple.weaknesses,
    hypotheses:simple.topWords.length ? [hypothesis('발음 패턴 가능성','반복되는 소리 구별 또는 조음 연습이 도움이 될 수 있습니다. 진단이 아닙니다.',simple.topWords.map(w=>w.basis).join('; '))] : [unmeasured('원인 가설','오류 근거 부족')],
    verification:[unmeasured('추가 확인','교사와 함께 최소대립쌍 듣기, 단어 읽기, 다른 지문 낭독을 비교하세요. 독해·문법·인지·학습장애는 별도 평가 없이 판단하지 않습니다.')],
    corrections:simple.topWords.map(w=>hypothesis(w.word,w.correction,w.basis)),
    fourWeekPlan:[1,2,3,4].map(week=>hypothesis(`${week}주차`,['목표 소리 듣기와 구별','단어→구절 연결','문장 운율과 의미 단위 읽기','새 지문 전이 및 재평가'][week-1],'현재 오류 단어와 유창성 관찰을 바탕으로 한 지도 제안')),
    growth:priorScore !== null && scores.overall !== null ? [observed('종합 점수 변화',`${priorScore} → ${scores.overall} (${scores.overall-priorScore >= 0 ? '+' : ''}${scores.overall-priorScore})`,'동일 학생 이전 Azure 평가')] : [unmeasured('이전 평가 비교','비교할 이전 점수가 없습니다.')],
    teacherOpinion:[hypothesis('교사용 의견','측정된 단어 오류를 먼저 교정하고, 다음 녹음에서 전이 여부를 확인하세요. 단일 녹음만으로 교육적 진단을 확정하지 마세요.','Azure 측정치와 공터 자체 지표')],
    parentSummary:[hypothesis('학부모 요약',`${simple.summary} 하루 약 10분, 5일 과제로 연습한 뒤 다시 녹음해 비교해 주세요.`,'현재 평가와 5일 연습 과제')],
  };
}
