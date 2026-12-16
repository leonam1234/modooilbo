import { ALL_ARTICLES } from "./news";
import type { Article } from "./types";
import { isSearchHidden } from "./visibility";

export interface TopicHub {
  slug: string;
  name: string;
  seoTitle: string;
  description: string;
  /** 기사 tags 배열과 대조할 키워드(대소문자 무시 부분·일치 매칭) */
  matchTags: readonly string[];
  /** 관련 카테고리 보조 가중치(선택) */
  relatedSlugs: readonly string[];
}

/**
 * 검색 수요가 검증된 핵심 주제 허브(16개).
 *
 * - 기존 기사 태그 링크가 전부 robots.txt 차단 경로(/search?q=...)로 빠져
 *   15,000건 이상의 내부 링크가 크롤 막다른 길에 머물던 문제를 해소한다.
 * - 각 허브는 최소 수십~수백 건의 실기사가 축적된 상시 주제만 엄선해 얇은(thin) 페이지를 만들지 않는다.
 */
export const TOPIC_HUBS: readonly TopicHub[] = [
  {
    slug: "nara-bids",
    name: "나라장터·공공입찰",
    seoTitle: "나라장터 공공입찰 공고 모음 — 조달청 용역·공사 입찰 일정",
    description: "조달청 나라장터 용역·공사·물품 입찰 공고를 추정가격, 참가자격, 낙찰하한율, 마감 시각 중심으로 정리한 공공입찰 허브입니다.",
    matchTags: ["나라장터", "나라장터입찰", "공공입찰", "공공조달", "전자입찰", "조달청", "적격심사", "적격심사제", "협상계약", "종합평가낙찰제"],
    relatedSlugs: ["sme-grants", "dart-contracts", "industry-supply"],
  },
  {
    slug: "public-jobs",
    name: "공공기관 채용·알리오",
    seoTitle: "공공기관 채용 공고 모음 — 알리오 정규직·청년인턴·블라인드 채용",
    description: "공공기관 경영정보 공개시스템(ALIO) 기준 정규직·무기계약직·청년인턴 채용 공고의 선발 인원, 전형 절차, 접수 마감일을 정리합니다.",
    matchTags: ["공공기관채용", "알리오채용", "블라인드채용", "청년인턴", "정규직채용", "무기계약직", "기간제채용", "체험형인턴"],
    relatedSlugs: ["labor-safety", "youth-welfare", "nara-bids"],
  },
  {
    slug: "sme-grants",
    name: "중소기업·정부지원금",
    seoTitle: "중소기업 정부지원금·정책자금 공고 모음 — 중기부·지자체 지원사업",
    description: "중소벤처기업부와 각 부처·지자체의 중소기업 정부지원금, 정책자금, R&D 바우처, 보조금 공고를 대상·지원 한도·기한별로 모았습니다.",
    matchTags: ["정부지원금", "중소기업", "중소벤처기업부", "기업지원", "정책자금", "중소벤처기업진흥공단"],
    relatedSlugs: ["small-biz", "startup-support", "export-trade"],
  },
  {
    slug: "small-biz",
    name: "소상공인·자영업 지원",
    seoTitle: "소상공인·자영업 지원사업 모음 — 정책자금·상권·피해예방 안내",
    description: "소상공인과 자영업자를 위한 정부·지자체 지원금, 골목상권·전통시장 활성화, 경영 부담 완화 및 사기 피해 예방 정보를 정리합니다.",
    matchTags: ["소상공인", "소상공인지원", "자영업자", "자영업자피해예방", "골목상권", "전통시장", "지역상권"],
    relatedSlugs: ["sme-grants", "startup-support", "finance-economy"],
  },
  {
    slug: "startup-support",
    name: "창업지원·스타트업",
    seoTitle: "창업지원·스타트업 공고 모음 — 예비창업자·입주공간·K-Startup",
    description: "예비창업자와 초기 스타트업을 위한 창업지원금, 창업보육 입주공간, 예비사회적기업 지정, 벤처투자 및 데모데이 공고를 정리합니다.",
    matchTags: ["예비창업자", "창업지원", "창업기업", "스타트업", "창업공간", "KStartup", "AI스타트업", "예비사회적기업", "벤처투자"],
    relatedSlugs: ["sme-grants", "ai-digital", "small-biz"],
  },
  {
    slug: "dart-contracts",
    name: "공급계약·DART 공시",
    seoTitle: "단일판매·공급계약 DART 공시 모음 — 상장사 수주·계약금액 분석",
    description: "금융감독원 전자공시(DART) 기반 상장사의 단일판매·공급계약 체결, 계약금액, 매출 대비 비중과 계약기간 변경 공시를 정리합니다.",
    matchTags: ["공급계약", "DART", "전자공시", "계약금액", "계약기간", "수주공시"],
    relatedSlugs: ["nara-bids", "industry-supply", "finance-economy"],
  },
  {
    slug: "ai-digital",
    name: "AI·클라우드·데이터",
    seoTitle: "AI·클라우드·데이터 정책·지원사업 모음 — 과기정통부·디지털전환",
    description: "과학기술정보통신부 등 정부의 인공지능(AI), 클라우드, 데이터 바우처, SaaS 지원사업과 디지털정부·사이버보안 동향을 모았습니다.",
    matchTags: ["인공지능", "AI", "클라우드", "데이터", "과학기술정보통신부", "SaaS지원사업", "데이터바우처", "디지털정부", "정보보안"],
    relatedSlugs: ["startup-support", "industry-supply", "nara-bids"],
  },
  {
    slug: "bio-mfds",
    name: "식약처·바이오·식품의약",
    seoTitle: "식약처 규제·바이오·식품의약 안전 모음 — 허가 가이드라인·회수 공지",
    description: "식품의약품안전처의 의약품·의료기기 인허가 가이드라인, 혁신제품 사전상담, 식품·의약품 안전사용기준 및 회수 정보를 정리합니다.",
    matchTags: ["식품의약품안전처", "식약처", "바이오", "의약품", "의료기기", "제약바이오", "바이오헬스규제", "식품회수"],
    relatedSlugs: ["youth-welfare", "industry-supply", "export-trade"],
  },
  {
    slug: "labor-safety",
    name: "고용노동·산업안전",
    seoTitle: "고용노동·산업안전 정책 모음 — 위험성평가·중대재해·근로기준",
    description: "고용노동부와 안전보건공단의 위험성평가, 중대재해 예방, 산업안전 교육 지원, 근로조건 및 일자리 정책을 실무 관점으로 정리합니다.",
    matchTags: ["고용노동부", "산업안전", "위험성평가", "중대재해", "한국산업안전보건공단", "산업안전교육", "고용정책"],
    relatedSlugs: ["public-jobs", "sme-grants", "industry-supply"],
  },
  {
    slug: "export-trade",
    name: "수출지원·통상·관세",
    seoTitle: "수출지원·통상·관세 정보 모음 — 수출바우처·해외진출·K-푸드",
    description: "중소·중견 수출기업을 위한 수출지원사업, 관세청 AEO 혜택, 해외 조달·전시회 참가 지원과 통상·인증 가이드를 모았습니다.",
    matchTags: ["수출지원", "수출기업", "관세청", "해외진출", "중소기업수출", "지식재산분쟁지원", "K상표인증"],
    relatedSlugs: ["sme-grants", "industry-supply", "dart-contracts"],
  },
  {
    slug: "real-estate-infra",
    name: "국토교통·부동산·인프라",
    seoTitle: "국토교통·부동산·인프라 뉴스 모음 — 주택청약·교통·항공·SOC",
    description: "국토교통부의 주택청약·부정청약 단속, 철도·도로·항공 운수권 확대, 도시재생 및 공공 인프라 사업 소식을 정리합니다.",
    matchTags: ["국토교통부", "부동산", "주택청약", "부동산부정청약", "항공회담", "지방공항활성화", "도시재생"],
    relatedSlugs: ["nara-bids", "finance-economy", "ocean-agri"],
  },
  {
    slug: "finance-economy",
    name: "금융·거시경제·공정거래",
    seoTitle: "금융·거시경제·공정거래 뉴스 모음 — 한은·재정경제부·공정위",
    description: "한국은행, 재정경제부, 금융위원회, 공정거래위원회의 금리·환율·자본시장 제도 개편과 소비자 보호·불공정행위 제재 소식을 전합니다.",
    matchTags: ["한국은행", "재정경제부", "금융위원회", "공정거래위원회", "자본시장선진화", "소비자보호", "국가데이터처"],
    relatedSlugs: ["dart-contracts", "small-biz", "real-estate-infra"],
  },
  {
    slug: "youth-welfare",
    name: "청년정책·보건복지",
    seoTitle: "청년정책·보건복지 지원 모음 — 청년연금·긴급복지·생활지원",
    description: "보건복지부와 관계부처의 청년 자산형성·연금보험료 지원, 긴급복지, 복지 사각지대 지원과 생활 밀착형 복지 제도를 정리합니다.",
    matchTags: ["보건복지부", "청년정책", "청년생애첫연금보험료지원", "복지사각지대", "긴급복지지원", "국민연금공단", "병무청"],
    relatedSlugs: ["public-jobs", "bio-mfds", "culture-edu"],
  },
  {
    slug: "industry-supply",
    name: "산업통상·제조·공급망",
    seoTitle: "산업통상·제조·공급망 뉴스 모음 — 미래차·표준·첨단산업",
    description: "산업통상부와 국가기술표준원의 제조업 경쟁력, 공급망 안정화, 미래차·SDV 국가표준, 에너지·첨단산업 정책 동향을 정리합니다.",
    matchTags: ["산업통상부", "제조업", "공급망", "국가기술표준원", "자동차산업", "SDV국가표준", "지식재산처"],
    relatedSlugs: ["ai-digital", "export-trade", "dart-contracts"],
  },
  {
    slug: "ocean-agri",
    name: "해양수산·농식품·환경",
    seoTitle: "해양수산·농식품·환경 정책 모음 — 농촌지원·탄소중립·해양안전",
    description: "해양수산부, 농림축산식품부, 기후에너지환경부의 농어촌 지원사업, 다회용기·탄소중립 보조금, 해양 안전·수산 정책을 모았습니다.",
    matchTags: ["해양수산부", "농림축산식품부", "기후에너지환경부", "해양경찰청", "다회용기지원", "탄소중립", "농촌"],
    relatedSlugs: ["sme-grants", "real-estate-infra", "labor-safety"],
  },
  {
    slug: "culture-edu",
    name: "문화·관광·교육",
    seoTitle: "문화·관광·교육 정책 모음 — 문체부·교육부·공연·사회적기업",
    description: "문화체육관광부와 교육부의 문화예술·관광·체육 지원사업, 예비사회적기업, 교육·장학 정책과 지역 문화 행사 정보를 정리합니다.",
    matchTags: ["문화체육관광부", "교육부", "문화체육관광형예비사회적기업", "관광", "예술의전당", "세종학당재단"],
    relatedSlugs: ["startup-support", "youth-welfare", "public-jobs"],
  },
] as const;

export const TOPIC_MAP: Record<string, TopicHub> = Object.fromEntries(
  TOPIC_HUBS.map((t) => [t.slug, t]),
);

const TAG_TO_TOPIC = new Map<string, TopicHub>();
for (const hub of TOPIC_HUBS) {
  for (const tag of hub.matchTags) {
    const key = tag.toLowerCase();
    if (!TAG_TO_TOPIC.has(key)) TAG_TO_TOPIC.set(key, hub);
  }
}

/** 개별 태그가 큐레이션된 주제 허브에 매칭되면 해당 허브를 반환한다. */
export function getTopicForTag(tag: string): TopicHub | undefined {
  return TAG_TO_TOPIC.get(tag.trim().toLowerCase());
}

/** 기사가 속한 주제 허브 목록(최대 3개, 중복 제거). */
export function getTopicsForArticle(article: Pick<Article, "tags">): TopicHub[] {
  const seen = new Set<string>();
  const out: TopicHub[] = [];
  for (const t of article.tags) {
    const hub = getTopicForTag(t);
    if (hub && !seen.has(hub.slug)) {
      seen.add(hub.slug);
      out.push(hub);
      if (out.length >= 3) break;
    }
  }
  return out;
}

const byNewest = (a: Article, b: Article) =>
  new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime();

/** 특정 주제 허브에 속하는 색인 가능 기사 목록(최신순, 광고·검색제외 글 제외). */
export function getArticlesByTopic(slug: string): Article[] {
  const hub = TOPIC_MAP[slug];
  if (!hub) return [];
  const tagSet = new Set(hub.matchTags.map((t) => t.toLowerCase()));
  return ALL_ARTICLES.filter(
    (a) =>
      !a.sponsor &&
      !isSearchHidden(a.slug) &&
      a.tags.some((t) => tagSet.has(t.trim().toLowerCase())),
  ).sort(byNewest);
}
