import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = { title: '문장으로 배우는 어휘 학습 (샘플)', robots: { index: false } };
export const viewport: Viewport = { width: 'device-width', initialScale: 1 };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return <html lang="ko"><body>{children}</body></html>;
}
