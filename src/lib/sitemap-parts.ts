import { CATEGORIES, BIZ_CATEGORIES } from "./categories";
import { ALL_ARTICLES } from "./news";
import { pageHref } from "./paginate";
import { getByCategory } from "./queries";
import { REPORTERS, REPORTER_INDEXABLE } from "./reporters";
import { SITE } from "./site";
import { EDITORIAL_SERIES } from "./editorial-series";
import { TOPIC_HUBS, getArticlesByTopic } from "./topics";
import { isSearchHidden } from "./visibility";

/**
 * 사이트맵 조각 구성 — 단일 sitemap.xml이 규격 상한(URL 50,000개 / 압축 전 50MB)에
 * 부딪히지 않도록 인덱스 + 조각 구조로 나눈다.
 *
 * /sitemap.xml                         ← 인덱스(최신 월 조각부터 내림차순)
 * /sitemap-pages.xml                   ← 홈·정책·카테고리 목록(페이지네이션 포함)
 * /sitemap-articles/<YYYY-MM>/sitemap.xml ← 월별 기사(최신 발행순 정렬)
 * /sitemap-articles/<YYYY>/sitemap.xml    ← 구 연도 경로 호환용(인덱스 미등재, 404 방지)
 */

const byNewestPublished = (a: { publishedAt: string }, b: { publishedAt: string }) =>
  new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();

export function indexableArticles() {
  return ALL_ARTICLES.filter((a) => !isSearchHidden(a.slug)).sort(byNewestPublished);
}

/** publishedAt은 KST 벽시계-as-Z 규약 — 9시간 빼서 실제 UTC로 보정한다. */
export function toUtc(iso: string): Date {
  return new Date(new Date(iso).getTime() - 9 * 3600 * 1000);
}

export function articleYear(a: { publishedAt: string }): string {
  return a.publishedAt.slice(0, 4);
}

export function articleMonth(a: { publishedAt: string }): string {
  return a.publishedAt.slice(0, 7);
}

/** 기사가 존재하는 연도(내림차순) — 레거시 경로 호환용. */
export function articleYears(): string[] {
  return [...new Set(indexableArticles().map(articleYear))].sort().reverse();
}

/** 기사가 존재하는 연-월(내림차순, 예: 2026-12 → 2026-07) — 인덱스와 generateStaticParams가 공유한다. */
export function articleMonths(): string[] {
  return [...new Set(indexableArticles().map(articleMonth))].sort().reverse();
}

export function articlesOfYear(year: string) {
  return indexableArticles().filter((a) => articleYear(a) === year);
}

export function articlesOfMonth(month: string) {
  return indexableArticles().filter((a) => articleMonth(a) === month);
}

export const STATIC_PATHS = [
  "",
  "/about",
  "/newsroom",
  "/careers",
  "/subscribe",
  "/newsletter",
  "/advertise",
  "/tips",
  "/contact",
  "/ethics",
  "/transparency",
  "/corrections",
  "/policy",
  "/committee",
  "/ombudsman",
  "/terms",
  "/privacy",
  "/series",
  "/topic",
] as const;

export type Entry = { loc: string; lastmod?: Date; changefreq?: string; priority?: number };

const STATIC_POLICY: Record<string, { changefreq: string; priority: number }> = {
  "": { changefreq: "daily", priority: 1 },
  "/tips": { changefreq: "monthly", priority: 0.4 },
  "/subscribe": { changefreq: "weekly", priority: 0.5 },
  "/newsletter": { changefreq: "weekly", priority: 0.5 },
};

const latest = (list: typeof ALL_ARTICLES): Date | undefined =>
  list.length ? new Date(Math.max(...list.map((a) => toUtc(a.updatedAt ?? a.publishedAt).getTime()))) : undefined;

/** 홈·정책 페이지 + 카테고리 목록(2페이지 이상 포함) */
export function pageEntries(): Entry[] {
  const statics: Entry[] = STATIC_PATHS.map((p) => {
    const policy = STATIC_POLICY[p] ?? { changefreq: "monthly", priority: 0.3 };
    return {
      loc: `${SITE.url}${p}/`,
      ...(p === "" ? { lastmod: latest(ALL_ARTICLES) } : {}),
      changefreq: policy.changefreq,
      priority: policy.priority,
    };
  });

  const categories: Entry[] = [...CATEGORIES, ...BIZ_CATEGORIES].map((c) => {
    const list = getByCategory(c.slug);
    const lastmod = latest(list);
    // 사이트맵에는 1페이지(정본 허브)만 등재해 크롤 예산을 최신 기사와 핵심 허브에 집중시킨다.
    // 2페이지 이상 아카이브는 페이지 내 <Pagination> 링크로 자연 탐색한다.
    return {
      loc: `${SITE.url}${pageHref(`/${c.slug}/`, 1)}`,
      ...(lastmod ? { lastmod } : {}),
      changefreq: "hourly",
      priority: 0.8,
    };
  });

  // 기자 프로필(2026-08-14 실명 체제 전환과 함께 등재).
  // 기사 JSON-LD의 author가 이 URL을 가리키므로, 저자 신호가 실제로 닿으려면 색인 대상이어야 한다.
  // ⚠️ REPORTER_INDEXABLE 로 함께 게이트한다 — 스위치를 되돌렸을 때 noindex 페이지가
  //    사이트맵에 남아 있으면 검색엔진에 모순된 신호를 준다(그 드리프트를 구조적으로 차단).
  const reporters: Entry[] = REPORTER_INDEXABLE
    ? REPORTERS.map((r) => {
        const list = ALL_ARTICLES.filter((a) => a.author.name === r.name);
        const lastmod = latest(list);
        return {
          loc: `${SITE.url}${pageHref(`/reporter/${r.slug}/`, 1)}`,
          ...(lastmod ? { lastmod } : {}),
          changefreq: "daily",
          priority: 0.6,
        };
      })
    : [];

  const topicPages: Entry[] = TOPIC_HUBS.map((hub) => {
    const list = getArticlesByTopic(hub.slug);
    const lastmod = latest(list);
    return {
      loc: `${SITE.url}/topic/${hub.slug}/`,
      ...(lastmod ? { lastmod } : {}),
      changefreq: "daily",
      priority: 0.75,
    };
  });

  const seriesPages: Entry[] = EDITORIAL_SERIES.flatMap((series) => {
    const list = ALL_ARTICLES.filter((article) => article.series === series.slug);
    const lastmod = latest(list);
    return [{
      loc: `${SITE.url}/series/${series.slug}/`,
      ...(lastmod ? { lastmod } : {}),
      changefreq: "weekly",
      priority: 0.6,
    }];
  });

  return [...statics, ...categories, ...topicPages, ...reporters, ...seriesPages];
}

export function articleEntries(period: string): Entry[] {
  // 검색 제외 글은 indexableArticles() 단계에서 이미 걸러진다 — noindex 글이 사이트맵에 남으면 신호가 엇갈린다.
  const list = /^\d{4}-\d{2}$/.test(period) ? articlesOfMonth(period) : articlesOfYear(period);
  return list.map((a) => ({
    loc: `${SITE.url}/article/${a.slug}/`,
    lastmod: toUtc(a.updatedAt ?? a.publishedAt),
    changefreq: "weekly",
    priority: 0.7,
  }));
}
