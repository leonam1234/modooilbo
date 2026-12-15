import type { Metadata } from "next";
import Link from "next/link";

/**
 * 404 전용 메타데이터 — 루트 layout 의 homepage title/description/OG/robots 상속을 끊는다.
 * - title: 홈페이지("모두일보")와 분리해 404 페이지임을 명시.
 * - description / openGraph / twitter: null — 루트 SITE_DESCRIPTION 이 404 응답마다 중복 노출되어
 *   포털(네이버 서치어드바이저 등) 동일 description 경고를 유발하지 않도록 제거.
 * - robots: null — Next 15 가 /404 렌더에 <meta name="robots" content="noindex"> 를 스스로
 *   주입하므로(app-render NonIndex) null 로 상속만 끊어 단일 noindex 를 유지한다.
 * 같은 404.html 을 functions/partners/[[path]].ts 가 410 응답 본문으로도 쓴다.
 */
export const metadata: Metadata = {
  title: "페이지를 찾을 수 없습니다",
  description: null,
  robots: null,
  openGraph: null,
  twitter: null,
  other: { title: "페이지를 찾을 수 없습니다 | 모두일보" },
};

export default function NotFound() {
  return (
    <div className="container-page flex min-h-[60vh] flex-col items-center justify-center py-20 text-center">
      <p className="font-headline text-7xl font-black text-signal-600 dark:text-signal-400 sm:text-8xl">404</p>
      <h1 className="mt-4 font-headline text-2xl font-extrabold text-ink-900 dark:text-white sm:text-3xl">
        페이지를 찾을 수 없습니다
      </h1>
      <p className="mt-3 max-w-md text-ink-500 dark:text-ink-400">
        요청하신 페이지가 삭제되었거나 주소가 변경되었습니다. 입력하신 주소를 다시 확인해 주세요.
      </p>
      <div className="mt-7 flex flex-wrap justify-center gap-3">
        <Link
          href="/"
          className="rounded-md bg-signal-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-signal-700"
        >
          홈으로 가기
        </Link>
        <Link
          href="/search"
          className="rounded-md border border-ink-300 px-5 py-2.5 text-sm font-semibold text-ink-700 transition-colors hover:border-signal-500 hover:text-signal-600 dark:hover:text-signal-400 dark:border-ink-600 dark:text-ink-200"
        >
          기사 검색
        </Link>
      </div>
    </div>
  );
}
