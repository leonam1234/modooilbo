import data from "../../visibility/noindex.json";

/**
 * 검색 제외 기사 목록 — 정본은 `visibility/noindex.json`.
 *
 * 읽히지 않는 옛 글을 지우지 않고 검색에서만 뺀다(주소·본문은 그대로, 되돌리기 = 목록에서 줄 삭제).
 * 기사 머리말(frontmatter)에 두지 않는 이유: 기발행 기사 파일을 수천 개 건드리면 diff가 커지고
 * `publishedAt`·본문 불변 원칙(wiki/09 §4)을 흐린다. 목록 한 파일이면 하루 20줄 diff로 끝난다.
 * 근거·조건: wiki/decisions/0008-search-bad-signal-control.md 3라운드.
 */
const HIDDEN = new Set(Object.keys((data as { slugs: Record<string, unknown> }).slugs));

export function isSearchHidden(slug: string): boolean {
  return HIDDEN.has(slug);
}
