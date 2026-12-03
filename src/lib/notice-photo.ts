import { NOTICE_IMAGE_LIMIT } from './academy-notices';

export async function prepareNoticePhoto(file: File) {
  if (file.size > 25 * 1024 * 1024) throw new Error('사진은 한 장에 25MB 이하로 선택해 주세요.');
  const url = URL.createObjectURL(file), image = new Image();
  try {
    image.src = url;
    await image.decode().catch(() => { throw new Error('사진을 읽지 못했습니다. JPG 또는 PNG로 다시 선택해 주세요.'); });
    if (!image.naturalWidth || !image.naturalHeight) throw new Error('올바른 사진을 선택해 주세요.');
    const canvas = document.createElement('canvas');
    let maximum = 2400;
    for (let attempt = 0; attempt < 5; attempt++) {
      const ratio = Math.min(1, maximum / Math.max(image.naturalWidth, image.naturalHeight));
      canvas.width = Math.max(1, Math.round(image.naturalWidth * ratio)); canvas.height = Math.max(1, Math.round(image.naturalHeight * ratio));
      const context = canvas.getContext('2d');
      if (!context) throw new Error('사진을 처리하지 못했습니다.');
      context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const data = canvas.toDataURL('image/jpeg', Math.max(.6, .88 - attempt * .07));
      if ((data.length - data.indexOf(',') - 1) * .75 <= NOTICE_IMAGE_LIMIT) return data;
      maximum = Math.round(maximum * .82);
    }
    throw new Error('사진 크기를 줄이거나 필요한 부분만 잘라 다시 올려 주세요.');
  } finally { URL.revokeObjectURL(url); }
}
