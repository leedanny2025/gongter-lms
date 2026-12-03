// The recognizer runs in its own worker. Only the model files are cached.
export async function transcribe(buffer) {
  await import('./vendor/vosk-0.0.8.js');
  const rate = buffer.sampleRate;
  const modelURL = new URL('./vendor/english-0.15.tar.gz', import.meta.url);
  const model = new window.Vosk.Model(modelURL.href, -2);
  let recognizer;
  let timeout;
  try {
    return await new Promise((resolve, reject) => {
      timeout = setTimeout(() => reject(new Error('인식 준비가 오래 걸려요. 연결 상태를 확인하고 다시 시도해 주세요.')), 180000);
      const fail = () => reject(new Error('영어 인식기를 실행하지 못했어요. 브라우저 저장 공간과 연결 상태를 확인해 주세요.'));
      model.on('error', fail);
      model.on('load', ({ result }) => {
        if (!result) return fail();
        try {
          recognizer = new model.KaldiRecognizer(rate);
          const samples = buffer.getChannelData(0);
          const words = [];
          let offset = 0;
          let flushing = false;
          // Wait for each worker response before sending the next second of audio.
          function next() {
            if (offset < samples.length) {
              const end = Math.min(offset + rate, samples.length);
              recognizer.acceptWaveformFloat(samples.subarray(offset, end), rate);
              offset = end;
            } else {
              flushing = true;
              recognizer.retrieveFinalResult();
            }
          }
          recognizer.on('error', fail);
          recognizer.on('partialresult', next);
          recognizer.on('result', ({ result }) => {
            if (result.text) words.push(result.text);
            if (flushing) resolve(words.join(' ').trim());
            else next();
          });
          next();
        } catch { fail(); }
      });
    });
  } finally {
    clearTimeout(timeout);
    recognizer?.remove();
    model.terminate();
  }
}

// Match words in reading order. Repeated words each require a separate match.
export function unmatchedWords(passage, transcript) {
  const tokenize = s => s.toLowerCase().match(/[a-z]+(?:'[a-z]+)?/g) || [];
  const expected = tokenize(passage);
  const heard = tokenize(transcript);
  const lengths = Array.from({ length: expected.length + 1 }, () => new Uint16Array(heard.length + 1));
  for (let i = 1; i <= expected.length; i++) {
    for (let j = 1; j <= heard.length; j++) {
      lengths[i][j] = expected[i - 1] === heard[j - 1] ? lengths[i - 1][j - 1] + 1 : Math.max(lengths[i - 1][j], lengths[i][j - 1]);
    }
  }
  let i = expected.length, j = heard.length;
  const missing = [];
  while (i > 0) {
    if (j > 0 && expected[i - 1] === heard[j - 1]) { i--; j--; }
    else if (j > 0 && lengths[i][j - 1] > lengths[i - 1][j]) j--;
    else missing.push(expected[--i]);
  }
  return missing.reverse();
}
