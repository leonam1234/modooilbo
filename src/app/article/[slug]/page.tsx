import type { Metadata } from "next";
import { metaDescription } from "@/lib/seo";
import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ALL_ARTICLES } from "@/lib/news";
import { getArticleBySlug, getRelated, getPrevNext, getMostRead, getThreeLineSummary } from "@/lib/queries";
import { CATEGORY_MAP } from "@/lib/categories";
import { formatKoreanDateTime, toKstIso } from "@/lib/utils";
import { ArticleCard } from "@/components/ArticleCard";
import { RankingList } from "@/components/RankingList";
import { AdSlot } from "@/components/AdSlot";
import { isSearchHidden } from "@/lib/visibility";
import { ArticleActions } from "@/components/ArticleActions";
import { CommentSection } from "@/components/CommentSection";
import { ListenButton } from "@/components/ListenButton";
import { RecentArticles } from "@/components/RecentArticles";
import { ReactionBar } from "@/components/ReactionBar";
import { ThreeLineSummary } from "@/components/ThreeLineSummary";
import { EventEndedNotice } from "@/components/EventEndedNotice";
import { ViewBeacon } from "@/components/ViewBeacon";
import { ViewCount } from "@/components/ViewCount";
import { ImageLightbox } from "@/components/ImageLightbox";
import { ReadingProgress } from "@/components/ReadingProgress";
import { ArticleBody, articleSpeechText, splitSources, sourceLinks } from "@/components/ArticleBody";
import { ReportingBadge } from "@/components/ReportingBadge";
import { ReportingDisclosure } from "@/components/ReportingDisclosure";
import { ReporterInsight } from "@/components/ReporterInsight";
import { MethodologyNote, ReaderChecklist } from "@/components/EditorialEvidence";
import { SponsorBadge, SponsorFooter } from "@/components/SponsorNotice";
import { sponsorName } from "@/lib/sponsors";
import { ogImageUrl, displayImageUrl } from "@/lib/stock";
import { getReporterByName } from "@/lib/reporters";
import { SITE, absoluteUrl } from "@/lib/site";
import { CONTENT_USE_POLICY } from "@/lib/content-use-policy";
import { getEditorialSeries } from "@/lib/editorial-series";
import { getTopicForTag, getTopicsForArticle } from "@/lib/topics";
import JsonLd from "@/components/JsonLd";
import { PortalMeta } from "@/components/PortalMeta";
import { PlainEmailLink, PUBLIC_EMAILS } from "@/components/PlainEmail";

// 기사 대표 이미지(AI 생성 스톡)는 전부 16:9 1200×675 원본이다.
// og:image·구조화데이터에 실제와 다른 치수를 신고하면 스크레이퍼가 잘못 자르고
// 구조화데이터 검증에서도 어긋나므로, 여기 한 곳에서 실제 치수를 관리한다.
const ARTICLE_IMAGE_WIDTH = 1200;
const ARTICLE_IMAGE_HEIGHT = 675;

// 정적 export: 전체 기사 슬러그만 생성, 그 외 경로는 404
export const dynamicParams = false;

export function generateStaticParams() {
  return ALL_ARTICLES.map((a) => ({ slug: a.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const a = getArticleBySlug(slug);
  if (!a) return { title: "기사를 찾을 수 없습니다" };
  const imageUrl = absoluteUrl(ogImageUrl(a)); // og는 webp 미지원 스크레이퍼 대비 jpg 고정
  const cat = CATEGORY_MAP[a.category];
  return {
    title: a.title,
    description: metaDescription(a),
    // <meta name="author">는 각 기사의 실제 기자명(루트 layout의 전역 "모두일보"를 덮어씀).
    // 발행처(publisher)는 계속 "모두일보" — JSON-LD NewsArticle.publisher/@id organization로 게재.
    authors: [{ name: a.author.name }],
    alternates: { canonical: `/article/${a.slug}/` },
    openGraph: {
      title: a.title,
      description: metaDescription(a),
      type: "article",
      locale: "ko_KR",
      siteName: "모두일보",
      url: `/article/${a.slug}/`,
      images: [{ url: imageUrl, ...(a.brandOriginalImages ? {} : { width: ARTICLE_IMAGE_WIDTH, height: ARTICLE_IMAGE_HEIGHT }), alt: a.title }],
      // KST 벽시계-as-Z 저장값을 그대로 내보내면 9시간 미래가 된다(JSON-LD와도 모순).
      // 같은 페이지의 datePublished와 동일하게 +09:00 오프셋으로 표기.
      publishedTime: toKstIso(a.publishedAt),
      modifiedTime: toKstIso(a.updatedAt ?? a.publishedAt),
      authors: [a.author.name],
      section: cat?.name,
      tags: a.tags,
    },
    twitter: {
      card: "summary_large_image",
      title: a.title,
      description: metaDescription(a),
      images: [imageUrl],
    },
    // title: <meta name="title">(포털용) — 기사 페이지는 사이트명이 아니라 <title>과 동일한
    // "기사제목 | 모두일보"(연합뉴스 관례). other를 여기서 정의하면 루트 layout의 other가
    // 통째로 덮이므로(얕은 병합) title을 빼먹으면 안 된다.
    other: { title: `${a.title} | 모두일보`, news_keywords: a.tags.join(", ") },
    // 검색 제외 목록(visibility/noindex.json)에 오른 옛 글 — 색인만 빼고 링크는 따라가게 둔다.
    ...(isSearchHidden(a.slug) ? { robots: { index: false, follow: true } } : {}),
  };
}

export default async function ArticlePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const article = getArticleBySlug(slug);
  if (!article) notFound();

  const reporter = getReporterByName(article.author.name);
  const cat = CATEGORY_MAP[article.category];
  const related = getRelated(article, 6);
  const { prev, next } = getPrevNext(article);
  const readMinutes = Math.max(1, Math.round(article.body.join(" ").length / 600));
  const articleUrl = `${SITE.url}/article/${article.slug}/`;
  const imageUrl = absoluteUrl(displayImageUrl(article));
  const editorialSeries = getEditorialSeries(article.series);
  const articleTopics = getTopicsForArticle(article);

  const isOpinion = article.type === "opinion" || article.category === "opinion";
  const wordCount = article.body.join(" ").trim().split(/\s+/).filter(Boolean).length;

  const articleCitations = sourceLinks(splitSources(article.body)[2]).map((l) => ({
    "@type": "CreativeWork",
    name: l.org,
    url: l.url,
  }));

  const newsArticleLd = {
    "@context": "https://schema.org",
    // ⚠️ 광고성 콘텐츠는 NewsArticle 로 표시하지 않는다. 광고를 기사로 신고하면
    //    검색엔진에 잘못된 정보를 주는 것이고, 발각 시 사이트 전체 신뢰도에 영향을 준다.
    //    AdvertiserContentArticle(Article 하위 타입, 구글 공식 인정)로 표시하고 sponsor 를
    //    명시한다. 종전의 "Advertisement"는 schema.org에 없는 타입이라 구글이 블록 전체를
    //    무시했다(2026-08-14 점검에서 발견).
    "@type": article.sponsor ? "AdvertiserContentArticle" : isOpinion ? "OpinionNewsArticle" : "NewsArticle",
    ...(article.sponsor && !article.sponsorDisclosure
      ? {
          sponsor: {
            "@type": "Organization",
            name: sponsorName(article.sponsor),
          },
        }
      : {}),
    mainEntityOfPage: { "@type": "WebPage", "@id": articleUrl },
    headline: article.title.slice(0, 110),
    description: metaDescription(article),
    image: [{ "@type": "ImageObject", url: imageUrl, ...(article.brandOriginalImages ? {} : { width: ARTICLE_IMAGE_WIDTH, height: ARTICLE_IMAGE_HEIGHT }) }],
    thumbnailUrl: imageUrl,
    datePublished: toKstIso(article.publishedAt),
    dateModified: toKstIso(article.updatedAt ?? article.publishedAt),
    keywords: article.tags.join(","),
    wordCount,
    inLanguage: "ko-KR",
    isAccessibleForFree: true,
    author: reporter
      ? [{ "@type": "Person", name: article.author.name, jobTitle: article.author.role, url: `${SITE.url}/reporter/${reporter.slug}/` }]
      : [{ "@type": "Organization", "@id": `${SITE.url}/#organization`, name: article.author.name }],
    publisher: {
      "@type": "Organization",
      "@id": `${SITE.url}/#organization`,
      name: "모두일보",
      logo: {
        "@type": "ImageObject",
        url: `${SITE.url}/logo.png`,
        width: 512,
        height: 512,
      },
    },
    articleSection: cat?.name,
    ...(article.tags.length
      ? {
          about: article.tags.slice(0, 5).map((t) => ({
            "@type": "Thing",
            name: t,
          })),
        }
      : {}),
    speakable: {
      "@type": "SpeakableSpecification",
      cssSelector: ["h1"],
    },
    ...(editorialSeries
      ? {
          isPartOf: {
            "@type": "CreativeWorkSeries",
            name: editorialSeries.name,
            url: `${SITE.url}/series/${editorialSeries.slug}/`,
          },
        }
      : {}),
    // 출처 계보(P2-02) — 본문 하단 사람용 출처 블록과 같은 파서 출력을 기계용으로 병기한다.
    // 파서가 기관을 못 뽑으면 빈 배열이 되므로 조건부로만 싣는다.
    ...(articleCitations.length ? { citation: articleCitations } : {}),
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "홈", item: `${SITE.url}/` },
      ...(cat
        ? [
            {
              "@type": "ListItem",
              position: 2,
              name: cat.name,
              item: `${SITE.url}/${article.category}/`,
            },
          ]
        : []),
      {
        "@type": "ListItem",
        position: cat ? 3 : 2,
        name: article.title,
        item: articleUrl,
      },
    ],
  };

  return (
    <div className="container-page py-8">
      <JsonLd data={newsArticleLd} />
      <JsonLd data={breadcrumbLd} />
      {/* 포털용 itemprop 계열(연합뉴스 관례) — 기사는 <title>과 동일한 제목·요약·대표(og) 이미지 */}
      <PortalMeta
        name={`${article.title} | 모두일보`}
        description={metaDescription(article)}
        image={absoluteUrl(ogImageUrl(article))}
      />
      {/* article:publisher(연합뉴스 관례 — 발행 주체 URL). property= 메타는 Metadata API other로
          못 넣지만(name=으로 렌더됨) React 19가 body 렌더 <meta>를 head로 승격한다(itemProp 제외). */}
      <meta property="article:publisher" content={`${SITE.url}/`} />
      <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[minmax(0,1fr)_300px] lg:gap-10">
        <article className="min-w-0">
          <nav className="mb-4 flex min-w-0 items-center gap-1.5 text-xs text-ink-500 dark:text-ink-400">
            <Link href="/" className="hover:text-signal-600 dark:hover:text-signal-400">홈</Link>
            <span aria-hidden>/</span>
            <Link href={`/${article.category}`} className="shrink-0 hover:text-signal-600 dark:hover:text-signal-400">
              {cat?.name}
            </Link>
            <span aria-hidden>/</span>
            <span aria-current="page" className="truncate text-ink-500 dark:text-ink-400">
              {article.title}
            </span>
          </nav>

          {/* 광고성 콘텐츠는 제목보다 먼저 알린다 — 읽기 시작한 뒤 알면 늦다. */}
          {article.sponsor && <SponsorBadge sponsor={article.sponsor} disclosure={article.sponsorDisclosure} />}
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <Link
              href={`/${article.category}`}
              className="text-signal-600 hover:text-signal-700 dark:text-signal-400"
            >
              {cat?.name}
            </Link>
            {editorialSeries && (
              <>
                <span aria-hidden className="text-ink-300 dark:text-ink-700">/</span>
                <Link
                  href={`/series/${editorialSeries.slug}/`}
                  className="rounded-full border border-ink-200 px-2.5 py-1 text-xs text-ink-700 hover:border-signal-400 hover:text-signal-600 dark:border-ink-700 dark:text-ink-200 dark:hover:text-signal-400"
                >
                  기획 · {editorialSeries.name}
                </Link>
              </>
            )}
          </div>
          <h1 className="mt-2 font-headline text-3xl font-extrabold leading-tight text-ink-900 dark:text-white sm:text-4xl sm:leading-tight">
            {article.title}
          </h1>
          {/* id: 가+/가− 글자 확대 대상(본문과 함께 커져야 위계가 안 뒤집힘) */}
          <p id="article-lede" className="mt-4 text-lg leading-relaxed text-ink-600 dark:text-ink-300">
            {article.summary}
          </p>

          <div className="mt-5 flex flex-col gap-3 border-y border-ink-100 py-3 dark:border-ink-800 sm:flex-row sm:items-center sm:justify-between">
            <div className="text-sm text-ink-500">
              {reporter ? (
                <Link
                  href={`/reporter/${reporter.slug}`}
                  className="font-medium text-ink-800 hover:underline dark:text-ink-100"
                >
                  {article.author.name}
                </Link>
              ) : (
                <span className="font-medium text-ink-800 dark:text-ink-100">{article.author.name}</span>
              )}{" "}
              {article.author.role} ·{" "}
              <span>
                입력 <time dateTime={toKstIso(article.publishedAt)}>{formatKoreanDateTime(article.publishedAt)}</time>
              </span>
              {article.updatedAt && (
                <span className="ml-2">
                  수정 <time dateTime={toKstIso(article.updatedAt)}>{formatKoreanDateTime(article.updatedAt)}</time>
                </span>
              )}
              <ReportingBadge article={article} className="ml-2 align-middle" />
              <ViewCount articleId={article.id} />
              <span className="ml-2 text-ink-500 dark:text-ink-400">읽는 시간 {readMinutes}분</span>
            </div>
            <ArticleActions title={article.title} articleId={article.id} />
          </div>

          {article.youtubeId ? (
            <div className="mt-6">
              <div className="relative mx-auto aspect-[9/16] w-full max-w-sm overflow-hidden rounded-lg bg-ink-900">
                <iframe
                  src={`https://www.youtube.com/embed/${article.youtubeId}`}
                  title={article.title}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                  className="absolute inset-0 h-full w-full border-0"
                />
              </div>
              {article.imageCaption && (
                <p className="mt-2 text-center text-xs text-ink-500 dark:text-ink-400">{article.imageCaption}</p>
              )}
            </div>
          ) : !article.brandOriginalImages && (
          <figure id="article-hero" className="mt-6">
            <div className="relative aspect-[16/9] w-full overflow-hidden rounded-lg bg-ink-100 dark:bg-ink-800">
              <Image
                src={displayImageUrl(article)}
                alt={article.imageAlt ?? article.imageCaption ?? article.title}
                fill
                priority
                fetchPriority="high"
                sizes="(max-width:1024px) 100vw, 66vw"
                unoptimized
                className="object-cover animate-kenburns"
              />
            </div>
            {article.imageCaption && (
              <figcaption className="mt-2 text-xs text-ink-500 dark:text-ink-400">{article.imageCaption}</figcaption>
            )}
          </figure>
          )}

          {/* 영상(쇼츠) 기사는 본문 듣기 제외 — 영상과 TTS가 겹치지 않게 */}
          {!article.youtubeId && (
            <div className="no-print mt-6 flex justify-center">
              <ListenButton text={articleSpeechText(article)} />
            </div>
          )}

          {/* 종료된 행사·접수면 본문 앞에 안내를 띄운다(본문은 원문 그대로 보존). */}
          <EventEndedNotice endsAt={article.eventEndsAt} />

          <ThreeLineSummary lines={getThreeLineSummary(article)} />

          <ReaderChecklist items={article.readerChecklist} />

          {/* 광고(AdSense 수동 슬롯) — 본문 중간(일반 문단 3개 뒤, 뉴스 관행). 기사당 이 1개만.
              삽입 위치 판단은 본문 구조를 아는 ArticleBody가 한다(짧은 기사는 자동 제외). */}
          <ArticleBody body={article.body} sponsored={!!article.sponsor} brandOriginalImages={article.brandOriginalImages} midSlot={<AdSlot placement="article" className="!my-9" />} />

          <ReporterInsight article={article} />
          <MethodologyNote note={article.methodologyNote} />
          <ReportingDisclosure article={article} sourceCount={articleCitations.length} />

          {/* 본문 끝 고지 — 위 배지를 못 본 독자(본문부터 읽기 시작)를 위한 두 번째 표시.
              태그·댓글보다 앞에 둔다. 다 읽자마자 무엇을 읽었는지 알아야 한다. */}
          {article.sponsor && <SponsorFooter sponsor={article.sponsor} disclosure={article.sponsorDisclosure} />}

          {articleTopics.length > 0 && (
            <div className="mt-8 flex flex-wrap items-center gap-2 rounded-lg border border-ink-200/80 bg-ink-50/70 px-4 py-3 dark:border-ink-800 dark:bg-ink-900/60">
              <span className="text-xs font-bold text-ink-500 dark:text-ink-400">주제 허브</span>
              {articleTopics.map((hub) => (
                <Link
                  key={hub.slug}
                  href={`/topic/${hub.slug}/`}
                  className="rounded-full bg-white px-3 py-1 text-xs font-semibold text-signal-700 ring-1 ring-ink-200 transition-colors hover:bg-signal-50 hover:ring-signal-400 dark:bg-ink-800 dark:text-signal-400 dark:ring-ink-700"
                >
                  {hub.name} →
                </Link>
              ))}
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-2">
            {article.tags.map((t) => {
              const hub = getTopicForTag(t);
              return hub ? (
                <Link
                  key={t}
                  href={`/topic/${hub.slug}/`}
                  className="rounded-full bg-ink-100 px-3 py-1 text-sm text-ink-700 transition-colors hover:bg-signal-50 hover:text-signal-700 dark:bg-ink-800 dark:text-ink-200"
                >
                  #{t}
                </Link>
              ) : (
                <Link
                  key={t}
                  href={`/search?q=${encodeURIComponent(t)}`}
                  // 검색 결과 페이지로 크롤러를 보내지 않는다 — 태그 링크가 기사당 10개씩 쌓여
                  // 산출물에 고유 검색 URL이 6,350개 생기고, 구글이 실제로 1,479개를 크롤해
                  // 크롤 예산을 태웠다(2026-08-18 GSC 확인). robots.txt 차단과 이중 방어.
                  rel="nofollow"
                  className="rounded-full bg-ink-100 px-3 py-1 text-sm text-ink-600 transition-colors hover:bg-signal-50 hover:text-signal-700 dark:bg-ink-800 dark:text-ink-300"
                >
                  #{t}
                </Link>
              );
            })}
          </div>

          <div className="mt-6 border-t border-ink-100 pt-4 text-xs leading-relaxed text-ink-500 dark:text-ink-400 dark:border-ink-800">
            <p>{CONTENT_USE_POLICY.articleNotice}</p>
            <p className="no-print mt-1.5">
              기사에서 잘못된 정보나 오탈자를 발견하셨나요?{" "}
              <PlainEmailLink
                address={PUBLIC_EMAILS.correction}
                subject={`[정정요청] ${article.title}`}
                label="정정 요청하기"
                className="underline underline-offset-2 hover:text-signal-600 dark:hover:text-signal-400"
              />
              <span aria-hidden> · </span>
              <Link href="/ethics" className="underline underline-offset-2 hover:text-signal-600 dark:hover:text-signal-400">
                정정·반론 원칙
              </Link>
            </p>
          </div>

          <ViewBeacon articleId={article.id} />
          <ImageLightbox />
          <ReadingProgress />
          <div className="no-print">
            <ReactionBar articleId={article.id} />
          </div>

          <div className="mt-8 flex items-center justify-between gap-3 rounded-xl border border-ink-200 bg-ink-50 p-5 dark:border-ink-800 dark:bg-ink-900">
            <div>
              <p className="text-sm font-bold text-ink-900 dark:text-white">
                {article.author.name} <span className="font-normal text-ink-500">{article.author.role}</span>
              </p>
              <p className="mt-1 text-sm text-ink-500">
                modooilbo.com
              </p>
            </div>
            {reporter && (
              <Link
                href={`/reporter/${reporter.slug}`}
                className="shrink-0 rounded-md border border-ink-300 px-3 py-2 text-xs font-semibold text-ink-700 transition-colors hover:border-signal-500 hover:text-signal-600 dark:hover:text-signal-400 dark:border-ink-600 dark:text-ink-200"
              >
                기자의 다른 기사
              </Link>
            )}
          </div>

          <div className="no-print">
            {/* AI 활용 고지 + 정정요청 (정보통신망법 2026-07-07 시행 대응) */}
          <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-ink-100 bg-ink-50/60 px-4 py-3 text-xs leading-relaxed text-ink-500 dark:border-ink-800 dark:bg-ink-900/60 dark:text-ink-400">
            <span>
              {article.aiRole?.includes("none")
                ? "이 기사는 편집국이 직접 작성하고 검수했습니다."
                : "이 기사는 AI 도구를 활용해 작성되고 편집국 검수를 거쳤습니다."}{" "}
              <a href="/policy/" className="underline">운영정책</a>
            </span>
            <PlainEmailLink
              address={PUBLIC_EMAILS.help}
              subject={`[정정요청] ${article.title}`}
              body={`기사: https://modooilbo.com/article/${article.slug}/\n\n정정 요청 내용을 적어 주세요.`}
              label="정정요청·신고"
              className="shrink-0 font-semibold text-ink-700 underline dark:text-ink-200"
            />
          </div>

          <CommentSection articleId={article.id} />
          </div>

          {(prev || next) && (
            /* minmax(0,1fr): 긴 제목의 min-content가 트랙을 밀어 모바일 가로 스크롤을 만들던 버그 방지 */
            <nav
              aria-label="이전 다음 기사"
              className="no-print mt-10 grid grid-cols-[minmax(0,1fr)] gap-3 border-t border-ink-100 pt-8 dark:border-ink-800 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]"
            >
              {prev ? (
                <Link
                  href={`/article/${prev.slug}`}
                  className="group flex items-center gap-3 rounded-lg border border-ink-200 px-4 py-3.5 transition-colors hover:border-ink-400 dark:border-ink-800 dark:hover:border-ink-600"
                >
                  <span aria-hidden className="shrink-0 text-lg text-ink-500 dark:text-ink-400">‹</span>
                  <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded bg-ink-100 dark:bg-ink-800">
                    <Image src={displayImageUrl(prev)} alt="" fill sizes="64px" unoptimized className="object-cover" />
                  </span>
                  <span className="min-w-0">
                    <span className="block text-xs text-ink-500 dark:text-ink-400">이전 기사</span>
                    <span className="block truncate font-medium text-ink-800 group-hover:text-signal-700 dark:text-ink-100">
                      {prev.title}
                    </span>
                  </span>
                </Link>
              ) : (
                <span className="hidden sm:block" />
              )}
              {next ? (
                <Link
                  href={`/article/${next.slug}`}
                  className="group flex items-center justify-end gap-3 rounded-lg border border-ink-200 px-4 py-3.5 text-right transition-colors hover:border-ink-400 dark:border-ink-800 dark:hover:border-ink-600"
                >
                  <span className="min-w-0">
                    <span className="block text-xs text-ink-500 dark:text-ink-400">다음 기사</span>
                    <span className="block truncate font-medium text-ink-800 group-hover:text-signal-700 dark:text-ink-100">
                      {next.title}
                    </span>
                  </span>
                  <span className="relative h-12 w-16 shrink-0 overflow-hidden rounded bg-ink-100 dark:bg-ink-800">
                    <Image src={displayImageUrl(next)} alt="" fill sizes="64px" unoptimized className="object-cover" />
                  </span>
                  <span aria-hidden className="shrink-0 text-lg text-ink-500 dark:text-ink-400">›</span>
                </Link>
              ) : (
                <span className="hidden sm:block" />
              )}
            </nav>
          )}

          {related.length > 0 && (
            <section className="no-print mt-12">
              <h2 className="mb-5 border-b-2 border-ink-900 pb-2 font-headline text-xl font-extrabold text-ink-900 dark:border-ink-100 dark:text-white">
                관련 기사
              </h2>
              {/* md(사이드바 등장)에서는 본문 칼럼이 좁아 2열이면 제목이 2~3글자씩 꺾임 → 1열 */}
              <div className="grid gap-6 sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2">
                {related.map((a) => (
                  <ArticleCard key={a.id} article={a} variant="horizontal" showSummary={false} />
                ))}
              </div>
            </section>
          )}
        </article>

        <aside className="space-y-10">
          <RankingList
            count={6}
            pool={getMostRead(20).map((a) => ({ id: a.id, slug: a.slug, title: a.title, category: a.category, sponsor: a.sponsor }))}
          />
          <RecentArticles excludeId={article.id} />
          <div className="glass-card rounded-xl border border-ink-200 p-6 dark:border-ink-800">
            <h3 className="font-headline text-lg font-bold text-ink-900 dark:text-white">
              독립 저널리즘을 후원하세요
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-ink-500 dark:text-ink-300">
              광고가 아닌 독자의 힘으로 만드는 뉴스. 모두일보와 함께해 주세요.
            </p>
            <Link
              href="/subscribe"
              className="mt-4 block rounded-md bg-signal-600 py-2.5 text-center text-sm font-semibold text-white transition-colors hover:bg-signal-700"
            >
              후원·구독하기
            </Link>
          </div>
        </aside>
      </div>
    </div>
  );
}
