import data from "../../visibility/noindex.json";

/**
 * 검색 제외 기사 목록 — 정본은 `visibility/noindex.json`.
 *
 * 읽히지 않는 옛 글을 지우지 않고 검색에서만 뺀다(주소·본문은 그대로, 되돌리기 = 목록에서 줄 삭제).
 * 기사 머리말(frontmatter)에 두지 않는 이유: 기발행 기사 파일을 수천 개 건드리면 diff가 커지고
 * `publishedAt`·본문 불변 원칙(wiki/09 §4)을 흐린다. 목록 한 파일이면 하루 20줄 diff로 끝난다.
 * 근거·조건: wiki/decisions/0008-search-bad-signal-control.md 3라운드.
 */
// 초기 발행 파이프라인 점검용 내부 테스트 슬러그는 항상 검색 색인 대상에서 제외한다(파일·URL은 보존).
const INTERNAL_TEST_SLUGS = ["2026-06-30-agent-publishing-test"];
const HIDDEN = new Set([
  ...INTERNAL_TEST_SLUGS,
  ...Object.keys((data as { slugs: Record<string, unknown> }).slugs),
]);

export function isSearchHidden(slug: string): boolean {
  return HIDDEN.has(slug);
}
