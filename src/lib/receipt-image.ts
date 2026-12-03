import { MAX_RECEIPT_BYTES } from './director-worklog';

// Canvas re-encoding removes camera metadata and keeps mobile uploads small.
export async function prepareReceiptImage(file: File): Promise<string> {
  if (file.size > 25 * 1024 * 1024) throw new Error('사진은 25MB 이하로 선택해 주세요.');
  const url = URL.createObjectURL(file);
  const image = new Image();
  try {
    image.src = url;
    await image.decode().catch(() => { throw new Error('사진을 읽지 못했습니다. JPG 또는 PNG 사진으로 다시 선택해 주세요.'); });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('올바른 사진을 선택해 주세요.');
    const canvas = document.createElement('canvas');
    let maximum = 2400;
    for (let attempt = 0; attempt < 5; attempt++) {
      const ratio = Math.min(1, maximum / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('사진을 처리하지 못했습니다.');
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, canvas.width, canvas.height);
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', Math.max(.6, .88 - attempt * .07));
      if ((data.length - data.indexOf(',') - 1) * .75 <= MAX_RECEIPT_BYTES) return data;
      maximum = Math.round(maximum * .82);
    }
    throw new Error('사진 용량을 줄이지 못했습니다. 영수증 부분만 가까이 찍어 다시 올려 주세요.');
  } finally { URL.revokeObjectURL(url); }
}
