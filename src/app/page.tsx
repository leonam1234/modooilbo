import type { Metadata } from "next";
import Link from "next/link";
import { HeroLead } from "@/components/HeroLead";
import { AdSlot } from "@/components/AdSlot";
import { BizSectionGroup } from "@/components/BizSectionGroup";
import { SectionBlock } from "@/components/SectionBlock";
import { RankingList } from "@/components/RankingList";
import { getMostRead } from "@/lib/queries";
import { ALL_ARTICLES } from "@/lib/news";
import { isSearchHidden } from "@/lib/visibility";
import { NewsletterCTA } from "@/components/NewsletterCTA";
import { Reveal } from "@/components/Reveal";
import JsonLd from "@/components/JsonLd";
import { PortalMeta } from "@/components/PortalMeta";
import { SITE, SITE_DESCRIPTION, DEFAULT_OG_IMAGE } from "@/lib/site";
import { TOPIC_HUBS } from "@/lib/topics";

// 홈 이름값 단일화: 사이트 이름은 어디서나 "모두일보"만. 슬로건은 소셜 설명에서만 사용.
const HOME_DESCRIPTION =
  "모두일보는 기업에 필요한 공공데이터 뉴스와 경제·사회·국제·문화·스포츠·오피니언 종합뉴스를 전하는 독립 디지털 언론입니다. 정부지원금·공공입찰·계약거래·채용까지 기업에 필요한 공고를 원문에서 확인해 매일 발행하며, 수치의 기준과 마감 시각을 함께 밝힙니다.";
const HOME_SOCIAL_DESCRIPTION = "모두를 위한 신뢰의 뉴스, 모두일보";

// WebSite + NewsMediaOrganization을 하나의 @graph로 정리(@id 상호참조 유지).
// - name/브랜드명 = "모두일보" 단일화. alternateName(영문·변형명)은 두지 않는다 — 구글이 사이트
//   이름을 "모두일보"로 단일 인식하게 하기 위함(SEO 이름 인식 정합).
// - 법인명은 브랜드명과 별도로 legalName("주식회사 모두일보")에만 둔다.
// - url·@id의 도메인(modooilbo.com)은 유지.
const latestHomeArticles = [...ALL_ARTICLES]
  .filter((a) => !a.sponsor && !isSearchHidden(a.slug))
  .sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime())
  .slice(0, 12);

const siteGraphLd = {
  "@context": "https://schema.org",
  "@graph": [
    {
      "@type": "NewsMediaOrganization",
      "@id": `${SITE.url}/#organization`,
      name: SITE.name, // 브랜드명 = 모두일보
      legalName: SITE.legalName, // 운영 법인명(브랜드명과 별도)
      url: `${SITE.url}/`, // canonical(끝슬래시)과 동일 표기
      logo: { "@type": "ImageObject", url: `${SITE.url}/logo.png`, width: 512, height: 512 },
      foundingDate: SITE.regDate.replace(/\./g, "-"),
      // 인터넷신문 등록번호 — 포털·검색이 매체 실체를 기계 확인할 수 있는 식별자(2026-08-20 점검 반영)
      identifier: {
        "@type": "PropertyValue",
        propertyID: "인터넷신문 등록번호",
        value: SITE.regNumber,
      },
      address: {
        "@type": "PostalAddress",
        streetAddress: SITE.address,
        postalCode: SITE.addressZip,
        addressCountry: "KR",
      },
      contactPoint: {
        "@type": "ContactPoint",
        contactType: "customer service",
        email: SITE.email,
        telephone: SITE.tel,
      },
      ...(SITE.sameAs.length > 0 ? { sameAs: [...SITE.sameAs] } : {}),
    },
    {
      "@type": "WebSite",
      "@id": `${SITE.url}/#website`,
      name: "모두일보",
      url: `${SITE.url}/`, // canonical(끝슬래시)과 동일 표기 — 구글 사이트 이름 인식 정합
      inLanguage: "ko-KR",
      publisher: { "@id": `${SITE.url}/#organization` },
      potentialAction: {
        "@type": "SearchAction",
        target: `${SITE.url}/search/?q={search_term_string}`,
        "query-input": "required name=search_term_string",
      },
    },
    {
      "@type": "ItemList",
      "@id": `${SITE.url}/#latest-news`,
      name: "모두일보 최신 뉴스",
      itemListOrder: "https://schema.org/ItemListOrderDescending",
      itemListElement: latestHomeArticles.map((a, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${SITE.url}/article/${a.slug}/`,
        name: a.title,
      })),
    },
  ],
};

export const metadata: Metadata = {
  description: HOME_DESCRIPTION,
  alternates: {
    canonical: "/",
    types: {
      "application/rss+xml": "/rss.xml",
    },
  },
  // 이름값(og:title/twitter:title)은 "모두일보". 슬로건은 소셜 설명에만.
  openGraph: {
    title: "모두일보",
    description: HOME_SOCIAL_DESCRIPTION,
    type: "website",
    locale: "ko_KR",
    url: "/",
    siteName: "모두일보",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "모두일보",
    description: HOME_SOCIAL_DESCRIPTION,
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default function Home() {
  return (
    <>
      <JsonLd data={siteGraphLd} />
      {/* 포털용 itemprop 계열(연합뉴스 관례) — 홈은 사이트명·사이트 설명·기본 og 이미지 */}
      <PortalMeta
        name={SITE.name}
        description={SITE_DESCRIPTION}
        image={`${SITE.url}${DEFAULT_OG_IMAGE.url}`}
      />
      <h1 className="sr-only">모두일보</h1>

      {/* 히어로 행 — [좌: 리드 + 보조4 콤팩트] | [우: '많이 본' 랭킹 + 후원 CTA].
          모바일은 세로 스택(리드 → 보조4 → 많이 본 → 후원). '많이 본'을 히어로 우측에 고정해
          다시 아래로 밀리지 않게 한다. */}
      <section className="container-page py-6 sm:py-8">
        <div className="grid gap-8 md:grid-cols-[minmax(0,1fr)_280px] lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-x-10">
          <HeroLead />

          <aside className="space-y-8">
            <RankingList
              count={10}
              pool={getMostRead(20).map((a) => ({ id: a.id, slug: a.slug, title: a.title, category: a.category, sponsor: a.sponsor }))}
            />

            <div className="rounded-xl border border-ink-200 bg-ink-50 p-6 dark:border-ink-800 dark:bg-ink-900">
              <h3 className="font-headline text-lg font-bold text-ink-900 dark:text-white">
                독립 저널리즘을 후원하세요
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-ink-500 dark:text-ink-300">
                광고가 아닌 독자의 힘으로 만드는 뉴스. 모두일보의 후원회원이 되어주세요.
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
      </section>

      {/* 기업 데이터 뉴스(사업 축) — 히어로 직후, 종합뉴스 섹션들 위에 2열로 노출.
          사업 메뉴 6개 전부 노출: 기사 있는 카테고리(정부지원금)는 실제 카드, 나머지는 '준비 중' 카드. */}
      <BizSectionGroup />

      {/* 핵심 주제 허브 1-hop 바로가기 — 홈에서 주요 검색 허브로 직접 내부링크를 연결한다. */}
      <section className="container-page pt-8" aria-label="핵심 주제 허브">
        <div className="rounded-xl border border-ink-200/90 bg-ink-50/70 px-5 py-4 dark:border-ink-800 dark:bg-ink-900/60">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-headline text-sm font-extrabold text-ink-900 dark:text-white">
              핵심 주제 허브
            </h2>
            <Link
              href="/topic/"
              className="text-xs font-semibold text-signal-600 hover:underline dark:text-signal-400"
            >
              전체 16개 주제 보기 →
            </Link>
          </div>
          <div className="mt-3 flex flex-wrap gap-2">
            {TOPIC_HUBS.slice(0, 8).map((hub) => (
              <Link
                key={hub.slug}
                href={`/topic/${hub.slug}/`}
                className="rounded-full bg-white px-3.5 py-1.5 text-xs font-semibold text-ink-700 ring-1 ring-ink-200 transition-colors hover:bg-signal-50 hover:text-signal-700 hover:ring-signal-400 dark:bg-ink-800 dark:text-ink-200 dark:ring-ink-700 dark:hover:text-signal-400"
              >
                {hub.name}
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* 광고(AdSense 수동 슬롯) — 기업데이터 축과 종합뉴스 축이 갈리는 자연스러운 구분점.
          홈 전체에 이 1개만. 고정 크기라 자리가 미리 잡혀 있어 섹션이 밀리지 않는다(AdSlot.tsx). */}
      <AdSlot placement="home" className="container-page pt-10" />

      {/* 종합뉴스 — 헤더 하단줄 순서와 동일: 경제·사회·국제·문화·스포츠·오피니언.
          경제|사회, 국제|문화, 스포츠|오피니언 3쌍(홀수·단독 피처 없음).
          테크는 헤더에서 빠졌고(산업·트렌드가 흡수) 홈 그리드에서도 제외 — /tech·푸터로만 유지(색인 보존). */}
      <div className="container-page grid gap-x-10 gap-y-12 py-10 md:grid-cols-2">
        <Reveal><SectionBlock slug="economy" count={4} /></Reveal>
        <Reveal><SectionBlock slug="society" count={4} /></Reveal>
        <Reveal><SectionBlock slug="world" count={4} /></Reveal>
        <Reveal><SectionBlock slug="culture" count={4} /></Reveal>
        <Reveal><SectionBlock slug="sports" count={4} /></Reveal>
        <Reveal><SectionBlock slug="opinion" count={4} /></Reveal>
      </div>

      <NewsletterCTA />
    </>
  );
}
