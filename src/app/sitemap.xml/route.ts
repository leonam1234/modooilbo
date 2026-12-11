import { SITE } from "@/lib/site";
import { articleMonths, articlesOfMonth, indexableArticles, toUtc } from "@/lib/sitemap-parts";
import { esc } from "@/lib/xml";

/**
 * 사이트맵 인덱스 — URL을 직접 담지 않고 조각 사이트맵만 가리킨다.
 * 월별 조각을 최신 월(예: 2026-12)부터 내림차순 배치해 크롤러가 당월 신규 기사를
 * 최우선 수집하고, 마감된 과거 월 조각은 고정 lastmod로 불필요한 재크롤링을 줄인다.
 */
export const dynamic = "force-static";

export function GET() {
  const all = indexableArticles();
  const parts = [
    {
      loc: `${SITE.url}/sitemap-pages.xml`,
      lastmod: all.length
        ? new Date(Math.max(...all.map((a) => toUtc(a.updatedAt ?? a.publishedAt).getTime())))
        : undefined,
    },
    ...articleMonths().map((m) => {
      const list = articlesOfMonth(m);
      return {
        loc: `${SITE.url}/sitemap-articles/${m}/sitemap.xml`,
        lastmod: list.length
          ? new Date(Math.max(...list.map((a) => toUtc(a.updatedAt ?? a.publishedAt).getTime())))
          : undefined,
      };
    }),
  ];

  const body = parts
    .map(
      (p) =>
        `  <sitemap>\n    <loc>${esc(p.loc)}</loc>${p.lastmod ? `\n    <lastmod>${p.lastmod.toISOString()}</lastmod>` : ""}\n  </sitemap>`,
    )
    .join("\n");

  return new Response(
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</sitemapindex>\n`,
    { headers: { "content-type": "application/xml; charset=utf-8" } },
  );
}
