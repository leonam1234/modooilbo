import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader } from "@/components/PageHeader";
import JsonLd from "@/components/JsonLd";
import { DEFAULT_OG_IMAGE, SITE } from "@/lib/site";
import { TOPIC_HUBS, getArticlesByTopic } from "@/lib/topics";

export const metadata: Metadata = {
  title: "주제별 모아보기 — 공공입찰·채용·정부지원금·산업 이슈 허브",
  description:
    "나라장터 공공입찰, 알리오 공공기관 채용, 중소기업 정부지원금, DART 공급계약, AI·바이오·부동산·복지까지 모두일보의 핵심 주제별 기사를 한눈에 모았습니다.",
  alternates: { canonical: "/topic/" },
  openGraph: {
    title: "주제별 모아보기 | 모두일보",
    description:
      "나라장터 공공입찰, 공공기관 채용, 중소기업 정부지원금 등 핵심 주제별 기사를 한눈에 확인하세요.",
    type: "website",
    url: "/topic/",
    siteName: "모두일보",
    locale: "ko_KR",
    images: [DEFAULT_OG_IMAGE],
  },
  twitter: {
    card: "summary_large_image",
    title: "주제별 모아보기 | 모두일보",
    description:
      "나라장터 공공입찰, 공공기관 채용, 중소기업 정부지원금 등 핵심 주제별 기사를 한눈에 확인하세요.",
    images: [DEFAULT_OG_IMAGE.url],
  },
};

export default function TopicIndexPage() {
  const hubs = TOPIC_HUBS.map((hub) => {
    const articles = getArticlesByTopic(hub.slug);
    return { hub, count: articles.length, latest: articles[0] };
  });

  const ld = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE.url}/topic/`,
    url: `${SITE.url}/topic/`,
    name: "주제별 모아보기",
    description: "모두일보 핵심 주제별 뉴스·공고 허브 목록",
    inLanguage: "ko-KR",
    isPartOf: { "@id": `${SITE.url}/#website` },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: hubs.map(({ hub }, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${SITE.url}/topic/${hub.slug}/`,
        name: hub.name,
      })),
    },
  };

  return (
    <>
      <JsonLd data={ld} />
      <PageHeader
        title="주제별 모아보기"
        subtitle="공공입찰·공공기관 채용·정부지원금·산업 정책 등 검색 수요가 높은 핵심 이슈를 주제별로 정리했습니다."
        breadcrumb={[{ label: "주제별 모아보기" }]}
      />
      <div className="container-page py-10">
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {hubs.map(({ hub, count, latest }) => (
            <Link
              key={hub.slug}
              href={`/topic/${hub.slug}/`}
              className="group flex flex-col justify-between rounded-xl border border-ink-200 bg-white p-6 transition-colors hover:border-signal-500 dark:border-ink-800 dark:bg-ink-900 dark:hover:border-signal-500"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-headline text-lg font-extrabold text-ink-900 group-hover:text-signal-600 dark:text-white dark:group-hover:text-signal-400">
                    {hub.name}
                  </h2>
                  <span className="shrink-0 rounded-full bg-ink-100 px-2.5 py-0.5 text-xs font-semibold text-ink-600 dark:bg-ink-800 dark:text-ink-300">
                    {count}건
                  </span>
                </div>
                <p className="mt-2.5 text-sm leading-relaxed text-ink-600 dark:text-ink-300">
                  {hub.description}
                </p>
              </div>
              {latest && (
                <p className="mt-4 truncate border-t border-ink-100 pt-3 text-xs text-ink-500 dark:border-ink-800 dark:text-ink-400">
                  최신: {latest.title}
                </p>
              )}
            </Link>
          ))}
        </div>
      </div>
    </>
  );
}
