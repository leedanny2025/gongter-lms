This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## 학생 진도·단계별 시험 승인 시범

운영 학생 기록을 건드리지 않고 확인하려면 가상 학생 데이터 모드로 실행합니다.

```bash
LMS_MOCK_MODE=1 npm run dev -- -p 3100
```

`http://127.0.0.1:3100/student`에서 `src/lib/mockData.ts`의 가상 학생으로 로그인하고 `나의 진도`에서 단계, TIME, 컴퓨터 프로그램 시험 점수와 종이 시험 점수를 제출합니다. `http://127.0.0.1:3100/admin/progress`의 승인 대기함에서 값을 수정하거나 승인할 수 있습니다. 승인 후 학생 화면과 관리자 월간 진도표에 확정 기록이 표시됩니다. 관리자도 같은 화면에서 직접 확정 기록을 등록할 수 있습니다. 가상 데이터 모드는 개발 환경에서만 작동하며 서버를 재시작하면 기록이 사라집니다.

현재 LMS의 기존 PIN 로그인과 `/api/db`는 서버에서 역할별 쓰기 권한을 검증하지 않습니다. 따라서 이 승인 화면은 운영 배포 전 인증·API 권한 보호가 필요합니다. `LMS_MOCK_MODE`를 끄면 기존 LMS 저장소를 사용하므로 실제 학생 데이터를 통한 테스트는 하지 마세요.

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
