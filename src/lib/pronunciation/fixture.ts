const samplePhonemes: Record<string,string[]> = {
  sunny:['s','ʌ','n','i'],red:['r','ɛ','d'],bird:['b','ɝ','d'],tree:['t','r','iː'],outside:['aʊ','t','s','aɪ','d'],
};
export const mockAzureResult = {
  RecognitionStatus: 'Success',
  NBest: [{ PronunciationAssessment: { AccuracyScore: 77, FluencyScore: 72, CompletenessScore: 100, ProsodyScore: 75, PronScore: 76 }, Words: [
    ['It',95,'None','ɪt'],['is',93,'None','ɪz'],['sunny',49,'Mispronunciation','ˈsʌni'],['today',88,'None','təˈdeɪ'],
    ['I',98,'None','aɪ'],['can',90,'None','kæn'],['see',85,'None','siː'],['a',92,'None','ə'],['red',57,'Mispronunciation','rɛd'],['bird',43,'Mispronunciation','bɝd'],['in',89,'None','ɪn'],['the',86,'None','ðə'],['tree',52,'Mispronunciation','triː'],
    ['We',96,'None','wiː'],['can',91,'None','kæn'],['play',80,'None','pleɪ'],['outside',61,'Mispronunciation','ˌaʊtˈsaɪd'],
  ].map(([Word, AccuracyScore, ErrorType, ipa], index) => ({ Word, Offset: index * 4200000, Duration: 3500000, PronunciationAssessment: { AccuracyScore, ErrorType }, Phonemes: (samplePhonemes[String(Word).toLowerCase()] || [ipa]).map((Phoneme,part)=>({ Phoneme, PronunciationAssessment: { AccuracyScore: part===1 ? Number(AccuracyScore)-5 : AccuracyScore } })) })) }],
};
