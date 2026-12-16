import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArticleCard } from "@/components/ArticleCard";
import { PageHeader } from "@/components/PageHeader";
import { RankingList } from "@/components/RankingList";
import { RecentArticles } from "@/components/RecentArticles";
import JsonLd from "@/components/JsonLd";
import { getMostRead } from "@/lib/queries";
import { DEFAULT_OG_IMAGE, SITE } from "@/lib/site";
import { TOPIC_HUBS, TOPIC_MAP, getArticlesByTopic } from "@/lib/topics";

export const dynamicParams = false;

export function generateStaticParams() {
  return TOPIC_HUBS.map((t) => ({ slug: t.slug }));
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const hub = TOPIC_MAP[slug];
  if (!hub) return { title: "페이지를 찾을 수 없습니다" };
  const path = `/topic/${hub.slug}/`;
  return {
    title: hub.seoTitle,
    description: hub.description,
    alternates: { canonical: path },
    openGraph: {
      title: `${hub.seoTitle} | 모두일보`,
      description: hub.description,
      type: "website",
      url: path,
      siteName: "모두일보",
      locale: "ko_KR",
      images: [DEFAULT_OG_IMAGE],
    },
    twitter: {
      card: "summary_large_image",
      title: `${hub.seoTitle} | 모두일보`,
      description: hub.description,
      images: [DEFAULT_OG_IMAGE.url],
    },
  };
}

export default async function TopicHubPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const hub = TOPIC_MAP[slug];
  if (!hub) notFound();

  const all = getArticlesByTopic(hub.slug);
  const visible = all.slice(0, 30);
  const lead = visible[0];
  const rest = visible.slice(1);
  const relatedHubs = hub.relatedSlugs
    .map((s) => TOPIC_MAP[s])
    .filter((x): x is NonNullable<typeof x> => Boolean(x));

  const collectionLd = {
    "@context": "https://schema.org",
    "@type": "CollectionPage",
    "@id": `${SITE.url}/topic/${hub.slug}/`,
    url: `${SITE.url}/topic/${hub.slug}/`,
    name: hub.name,
    description: hub.description,
    inLanguage: "ko-KR",
    isPartOf: { "@id": `${SITE.url}/#website` },
    mainEntity: {
      "@type": "ItemList",
      itemListElement: visible.map((a, i) => ({
        "@type": "ListItem",
        position: i + 1,
        url: `${SITE.url}/article/${a.slug}/`,
        name: a.title,
      })),
    },
  };

  const breadcrumbLd = {
    "@context": "https://schema.org",
    "@type": "BreadcrumbList",
    itemListElement: [
      { "@type": "ListItem", position: 1, name: "홈", item: `${SITE.url}/` },
      { "@type": "ListItem", position: 2, name: "주제별 모아보기", item: `${SITE.url}/topic/` },
      { "@type": "ListItem", position: 3, name: hub.name, item: `${SITE.url}/topic/${hub.slug}/` },
    ],
  };

  return (
    <>
      <JsonLd data={collectionLd} />
      <JsonLd data={breadcrumbLd} />
      <PageHeader
        title={hub.name}
        subtitle={`${hub.description} (총 ${all.length}건)`}
        breadcrumb={[
          { label: "주제별 모아보기", href: "/topic/" },
          { label: hub.name },
        ]}
      />

      <div className="container-page grid gap-x-10 gap-y-10 py-10 lg:grid-cols-[minmax(0,1fr)_300px]">
        <div>
          {visible.length ? (
            <>
              {lead && (
                <ArticleCard
                  article={lead}
                  variant="horizontal"
                  priority
                  className="border-b border-ink-100 pb-8 dark:border-ink-800 [&_h3]:text-xl sm:[&_h3]:text-2xl"
                />
              )}
              {rest.length > 0 && (
                <div className="mt-8 grid gap-x-6 gap-y-9 sm:grid-cols-2 lg:grid-cols-3">
                  {rest.map((a) => (
                    <ArticleCard key={a.id} article={a} variant="feature" />
                  ))}
                </div>
              )}
            </>
          ) : (
            <p className="py-20 text-center text-ink-500 dark:text-ink-400">
              아직 등록된 기사가 없습니다.
            </p>
          )}

          {relatedHubs.length > 0 && (
            <section className="mt-12 border-t border-ink-200 pt-8 dark:border-ink-800">
              <h2 className="font-headline text-base font-bold text-ink-900 dark:text-white">
                관련 주제 허브
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {relatedHubs.map((rh) => (
                  <Link
                    key={rh.slug}
                    href={`/topic/${rh.slug}/`}
                    className="rounded-full border border-ink-200 px-3.5 py-1.5 text-sm font-medium text-ink-700 transition-colors hover:border-signal-500 hover:text-signal-600 dark:border-ink-700 dark:text-ink-200 dark:hover:border-signal-400 dark:hover:text-signal-400"
                  >
                    {rh.name}
                  </Link>
                ))}
                <Link
                  href="/topic/"
                  className="rounded-full border border-ink-200 px-3.5 py-1.5 text-sm font-medium text-ink-500 transition-colors hover:border-ink-400 hover:text-ink-800 dark:border-ink-700 dark:text-ink-400"
                >
                  전체 주제 보기 →
                </Link>
              </div>
            </section>
          )}
        </div>

        <aside className="space-y-10">
          <RankingList
            count={6}
            pool={getMostRead(20).map((a) => ({
              id: a.id,
              slug: a.slug,
              title: a.title,
              category: a.category,
              sponsor: a.sponsor,
            }))}
          />
          <RecentArticles />
        </aside>
      </div>
    </>
  );
}
