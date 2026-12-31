export default function PracticeMascot({ mood = 'happy', size = 96 }: { mood?: 'happy' | 'sad' | 'cheer'; size?: number }) {
  return <svg width={size} height={size} viewBox="0 0 100 100" aria-hidden="true" style={{ flex: 'none' }}>
    <ellipse cx="50" cy="94" rx="27" ry="4" fill="#00000018" />
    <path d="M50 22C49 13 41 7 30 8c1 10 9 16 20 14Z" fill="#46a302" />
    <path d="M50 22c0-10 8-17 20-16 0 11-9 17-20 16Z" fill="#6cc91f" />
    <path d="M50 30V19" stroke="#3c8a02" strokeWidth="4" strokeLinecap="round" />
    {mood === 'cheer' && <path d="M17 52 6 36M83 52l11-16" stroke="#e5a800" strokeWidth="8" strokeLinecap="round" />}
    <circle cx="50" cy="58" r="34" fill="#ffc933" />
    <path d="M22 77a34 34 0 0 0 56 0 38 38 0 0 1-56 0Z" fill="#eda900" />
    <circle cx="38" cy="54" r="9" fill="#fff" /><circle cx="62" cy="54" r="9" fill="#fff" />
    <circle cx="39" cy="55" r="5" fill="#3b2f1e" /><circle cx="61" cy="55" r="5" fill="#3b2f1e" />
    <circle cx="41" cy="53" r="1.7" fill="#fff" /><circle cx="63" cy="53" r="1.7" fill="#fff" />
    <circle cx="26" cy="66" r="4.5" fill="#ff9d76" /><circle cx="74" cy="66" r="4.5" fill="#ff9d76" />
    {mood === 'sad'
      ? <path d="M43 75q7-7 14 0" fill="none" stroke="#3b2f1e" strokeWidth="3" strokeLinecap="round" />
      : <path d="M40 68q10 14 20 0Z" fill="#7c2d12" stroke="#3b2f1e" strokeWidth="2" strokeLinejoin="round" />}
  </svg>;
}
