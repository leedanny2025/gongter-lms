import { transcribe, unmatchedWords } from './recognition.js';

const el = id => document.getElementById(id);
const player = el('player');
const limit = 120;
let recorder, stream, timer, clipURL, clip, generation = 0;
let phase = 'idle';

function render(next) {
  phase = next;
  const busy = ['requesting', 'recording', 'stopping', 'recognizing'].includes(next);
  el('record').hidden = next === 'recording' || next === 'stopping';
  el('record').disabled = busy;
  el('stop').hidden = next !== 'recording';
  el('file').disabled = busy;
  el('recognize').disabled = busy;
  el('review').hidden = !clip || ['requesting', 'recording', 'stopping'].includes(next);
  el('record').textContent = clip ? '다시 녹음' : '녹음 시작';
}
function status(text) { el('status').textContent = text; }
function stopTracks() { stream?.getTracks().forEach(track => track.stop()); stream = null; }
function stopRecording() {
  if (recorder?.state !== 'recording') return;
  render('stopping');
  clearInterval(timer);
  recorder.stop();
}
function useClip(blob) {
  if (!blob.size || blob.size > 5_000_000) throw new Error('5MB 이하의 녹음 파일을 선택해 주세요.');
  player.pause();
  if (clipURL) URL.revokeObjectURL(clipURL);
  clip = blob;
  clipURL = URL.createObjectURL(blob);
  player.src = clipURL;
  el('result').hidden = true;
  el('timer').textContent = '최대 2분';
  render('idle');
  status('준비됐어요. 녹음을 듣거나 영어로 인식해 보세요.');
}

el('record').onclick = async () => {
  if (phase !== 'idle') return;
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
    status('이 브라우저에서 녹음을 시작할 수 없어요. 녹음 파일을 선택해 주세요.');
    return;
  }
  player.pause();
  const version = ++generation;
  render('requesting');
  status('마이크 사용을 허용해 주세요.');
  try {
    const mic = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1 }, video: false });
    if (version !== generation) { mic.getTracks().forEach(track => track.stop()); return; }
    stream = mic;
    recorder = new MediaRecorder(mic, { audioBitsPerSecond: 64000 });
    const chunks = [];
    const format = recorder.mimeType;
    recorder.ondataavailable = event => { if (event.data.size) chunks.push(event.data); };
    recorder.onstop = () => {
      if (version !== generation) return;
      clearInterval(timer);
      stopTracks();
      recorder = null;
      render('idle');
      try { useClip(new Blob(chunks, { type: format || chunks[0]?.type })); }
      catch (error) { status(error.message); }
    };
    recorder.onerror = () => {
      ++generation;
      clearInterval(timer);
      stopTracks();
      recorder = null;
      render('idle');
      status('녹음이 중단됐어요. 다시 시도해 주세요.');
    };
    recorder.start();
    const start = Date.now();
    el('timer').textContent = '0초 / 120초';
    el('result').hidden = true;
    render('recording');
    status('녹음 중이에요.');
    timer = setInterval(() => {
      const seconds = Math.floor((Date.now() - start) / 1000);
      el('timer').textContent = seconds + '초 / 120초';
      if (seconds >= limit) stopRecording();
    }, 250);
  } catch (error) {
    if (version !== generation) return;
    stopTracks();
    render('idle');
    status(error.name === 'NotAllowedError' ? '마이크 권한을 허용하거나 녹음 파일을 선택해 주세요.' : '마이크를 열지 못했어요. 녹음 파일을 선택할 수도 있어요.');
  }
};
el('stop').onclick = stopRecording;
el('file').onchange = event => {
  const file = event.target.files[0];
  event.target.value = '';
  if (!file) return;
  try { useClip(file); } catch (error) { status(error.message); }
};
el('recognize').onclick = async () => {
  if (!clip || phase !== 'idle') return;
  const version = generation;
  render('recognizing');
  player.pause();
  el('result').hidden = true;
  status('영어 인식기를 준비하고 있어요…');
  try {
    const decoder = new OfflineAudioContext(1, 1, 16000);
    const buffer = await decoder.decodeAudioData(await clip.arrayBuffer());
    if (buffer.duration > limit + 1) throw new Error('2분 이하의 녹음을 선택해 주세요.');
    const transcript = await transcribe(buffer);
    if (version !== generation) return;
    if (!transcript) throw new Error('영어 단어를 인식하지 못했어요. 조금 더 가까이에서 다시 읽어 주세요.');
    const missing = unmatchedWords(el('passage').textContent, transcript);
    el('transcript').textContent = transcript;
    el('comparison').textContent = missing.length ? '인식 결과에서 확인되지 않은 단어 · ' + missing.join(', ') : '지문의 모든 단어가 순서대로 들렸어요.';
    el('result').hidden = false;
    status('인식이 끝났어요.');
  } catch (error) {
    if (version === generation) status(error.name === 'EncodingError' ? '이 파일을 읽지 못했어요. 다시 녹음하거나 다른 음성 파일을 골라 주세요.' : error.message);
  } finally {
    if (version === generation) render('idle');
  }
};
const ref = document.referrer && new URL(document.referrer);
if (ref && ref.origin === location.origin && /^\/student\/[\w-]+(?:\/homework)?\/?$/.test(ref.pathname)) {
  el('back').href = ref.pathname;
  el('back').textContent = /\/homework\/?$/.test(ref.pathname) ? '← 숙제 제출' : '← 학생 홈';
  el('back').hidden = false;
}
window.addEventListener('pagehide', () => {
  ++generation;
  stopRecording();
  clearInterval(timer);
  stopTracks();
  if (clipURL) URL.revokeObjectURL(clipURL);
  clip = clipURL = recorder = null;
  player.removeAttribute('src');
  player.load();
  el('result').hidden = true;
  el('transcript').textContent = '';
  el('comparison').textContent = '';
  el('timer').textContent = '최대 2분';
  status('');
  render('idle');
});
