'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { FileCheck2, FileText } from 'lucide-react';
import styles from './reports-hub.module.css';

const reportViews = [
  { href: '/admin/reports', label: '학생별 리포트', icon: FileText },
  { href: '/admin/reports/director', label: '원장님 보고', icon: FileCheck2 },
];

export default function ReportsLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  return <div className={styles.hub}>
    <header className={styles.header}><h1>리포트</h1><p>학생별 학습 현황과 원장님 보고를 한곳에서 관리하세요.</p></header>
    <nav className={styles.navigation} aria-label="리포트 종류">
      {reportViews.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={pathname === href ? 'page' : undefined}><Icon size={18} aria-hidden="true" />{label}</Link>)}
    </nav>
    {children}
  </div>;
}
