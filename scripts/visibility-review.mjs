#!/usr/bin/env node
/**
 * 모두일보 하루 한 번 「읽히지 않는 옛 글」 검토 — 조건을 모두 만족한 글만 소량씩 검색 제외.
 *
 *   node scripts/visibility-review.mjs            # 보기만(dry-run) — 보고서만 찍는다
 *   node scripts/visibility-review.mjs --apply    # visibility/noindex.json 에 덧붙이고 보고서를 남긴다
 *
 * 한 편이 대상이 되려면 아래를 **모두** 만족해야 한다(wiki/decisions/0008 3라운드).
 *   1. 발행 90일 경과(control.minAgeDays)
 *   2. 최근 30일 사람형 요청 0 (Cloudflare 요청 기록 · 한국 · 브라우저 · 봇 아님)
 *   3. 최근 30일 AI 답변용 읽기 0 (ChatGPT-User · Perplexity-User · OAI-SearchBot 등)
 *   4. 제도 해설·지원사업 글이 아님(카테고리·제목 낱말)
 *   5. 광고·정정 기록·연재 글이 아님
 *   + visibility/gsc-pages.csv 가 있으면 그 파일에서 노출 0 인 글만(서치콘솔 「실적 → 페이지」 내려받기)
 *
 * 멈춤 장치(하나라도 걸리면 새로 숨기지 않고 보고서만 남긴다):
 *   - control.paused = true
 *   - 최근 3일 검색 봇 요청 하루 평균이 그 앞 14일 하루 평균의 guardDropRatio(0.6) 아래
 *   - Cloudflare 기록을 못 읽음(자료 없이 숨기지 않는다)
 *
 * 숫자는 Cloudflare 표본 추정이다(10회 단위). 「0」 은 「표본에 한 번도 안 잡힘」 이라는 뜻이다.
 */
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join } from "node:path";
import process from "node:process";

const ROOT = process.cwd();
const APPLY = process.argv.includes("--apply");
const SITE_HOST = "modooilbo.com";
const ARTICLES_DIR = join(ROOT, "content", "articles");
const LIST_PATH = join(ROOT, "visibility", "noindex.json");
const CONTROL_PATH = join(ROOT, "visibility", "control.json");
const GSC_PATH = join(ROOT, "visibility", "gsc-pages.csv");
const REPORT_DIR = join(ROOT, "visibility", "reports");

// 남기는 글 — 지금 조용해도 오래 읽히고 AI 답변에 인용되는 종류.
const KEEP_CATEGORIES = new Set(["grants", "labor", "startup", "policy", "tips", "opinion"]);
const KEEP_TITLE = /지원|보조|장려금|수당|휴가|휴직|급여|연금|세액|공제|감면|신청|모집|접수|융자|대출|보증|바우처|환급|자격|요건|기준|방법|일정|마감|제도|개정|시행/;
// 먼저 정리할 종류(같은 조건이면 이쪽부터, 그 안에서는 오래된 것부터).
const FIRST_CATEGORIES = ["world", "sports", "culture", "deals", "industry", "bids", "tech", "economy", "society"];
const AI_READERS = ["ChatGPT-User", "Perplexity-User", "Claude-User", "OAI-SearchBot", "PerplexityBot", "Claude-SearchBot"];
const HUMAN_BROWSERS = ["ChromeMobile", "MobileSafari", "SamsungInternet", "Chrome", "Safari", "Edge", "Whale", "NaverWhale", "ChromeMobileiOS", "ChromeMobileWebview", "Firefox"];

const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));
const kstToday = () => new Date(Date.now() + 9 * 3600 * 1000).toISOString().slice(0, 10);
const isoHoursAgo = (h) => new Date(Date.now() - h * 3600 * 1000).toISOString().slice(0, 19) + "Z";

function frontmatter(text) {
  const m = text.match(/^---\n([\s\S]*?)\n---/);
  const fm = {};
  if (!m) return fm;
  for (const line of m[1].split("\n")) {
    const i = line.indexOf(":");
    if (i > 0 && !/^\s/.test(line)) fm[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  return fm;
}

function loadArticles() {
  return readdirSync(ARTICLES_DIR)
    .filter((f) => /\.mdx?$/.test(f))
    .map((f) => {
      const fm = frontmatter(readFileSync(join(ARTICLES_DIR, f), "utf8"));
      return {
        // 주소의 slug 는 항상 파일 이름이다(build-content.mjs) — 머리말의 slug 칸은 날짜가 빠진 짧은 이름이라 쓰지 않는다.
        slug: f.replace(/\.mdx?$/, ""),
        title: fm.title || "",
        category: fm.category || "",
        publishedAt: (fm.publishedAt || "").slice(0, 10),
        sponsor: Boolean(fm.sponsor) || fm.reporting === "sponsored" || /^\[광고\]/.test(fm.title || ""),
        correction: "correction" in fm,
        series: Boolean(fm.series),
      };
    })
    .filter((a) => /^\d{4}-\d{2}-\d{2}$/.test(a.publishedAt));
}

/** 이 Mac 에는 wrangler 설정 파일이 여러 곳에 있고 낡은 것도 섞여 있다 — 후보를 다 모아 실제로 되는 것을 쓴다. */
function wranglerTokens() {
  // whoami 는 만료된 로그인 토큰을 새로 고친다. 하루 실행용 사본에는 node_modules 가 없을 수 있어 WRANGLER_BIN 도 본다.
  for (const bin of [process.env.WRANGLER_BIN, join(ROOT, "node_modules", ".bin", "wrangler")]) {
    if (!bin || !existsSync(bin)) continue;
    try {
      execFileSync(bin, ["whoami"], { stdio: "ignore", timeout: 60000 });
      break;
    } catch {
      /* 로그인 안 됨·오프라인이면 아래에서 토큰 없음으로 끝난다 */
    }
  }
  const tokens = [];
  for (const p of [
    join(homedir(), ".wrangler", "config", "default.toml"),
    join(homedir(), "Library", "Preferences", ".wrangler", "config", "default.toml"),
    join(homedir(), ".config", ".wrangler", "config", "default.toml"),
  ]) {
    if (!existsSync(p)) continue;
    const token = readFileSync(p, "utf8").match(/^oauth_token\s*=\s*"([^"]+)"/m)?.[1];
    if (token) tokens.push(token);
  }
  return tokens;
}

async function cloudflareContext() {
  const tokens = process.env.CLOUDFLARE_API_TOKEN ? [process.env.CLOUDFLARE_API_TOKEN] : wranglerTokens();
  if (!tokens.length) throw new Error("Cloudflare 토큰 없음(wrangler 로그인 필요)");
  let last;
  for (const token of tokens) {
    try {
      const zone = (await cf(token, `zones?name=${SITE_HOST}`)).result?.[0];
      if (zone) return { token, zoneId: zone.id };
      last = new Error("이 계정에서 구역을 찾지 못함");
    } catch (e) {
      last = e;
    }
  }
  throw last;
}

async function cf(token, path, body) {
  const res = await fetch(`https://api.cloudflare.com/client/v4/${path}`, {
    method: body ? "POST" : "GET",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
  });
  const json = await res.json();
  if (!res.ok || json.errors?.length) throw new Error(`Cloudflare ${path} ${res.status}: ${JSON.stringify(json.errors || "").slice(0, 200)}`);
  return json;
}

const GROUPS = `query($z:string,$f:ZoneHttpRequestsAdaptiveGroupsFilter_InputObject){viewer{zones(filter:{zoneTag:$z}){httpRequestsAdaptiveGroups(limit:10000,filter:$f,orderBy:[count_DESC]){count dimensions{DIM}}}}}`;

async function groups(ctx, dim, filter) {
  const json = await cf(ctx.token, "graphql", { query: GROUPS.replace("DIM", dim), variables: { z: ctx.zoneId, f: filter } });
  return json.data.viewer.zones[0].httpRequestsAdaptiveGroups.map((r) => ({ key: r.dimensions[dim], count: r.count }));
}

const slugOf = (path) => path.match(/^\/article\/([^/]+)/)?.[1];

async function pathCounts(ctx, extra) {
  const out = new Map();
  // 30일을 10일씩 나눠 읽는다 — 한 번에 읽으면 줄 수 상한(10,000)에 걸려 조용히 잘린다.
  for (const [from, to] of [[720, 480], [480, 240], [240, 0]]) {
    const rows = await groups(ctx, "clientRequestPath", {
      datetime_geq: isoHoursAgo(from),
      datetime_lt: isoHoursAgo(to),
      clientRequestPath_like: "/article/%",
      ...extra,
    });
    if (rows.length >= 10000) throw new Error("Cloudflare 줄 수 상한에 닿음 — 구간을 더 잘게 나눠야 함");
    // 같은 질의를 한 번 더 읽어 줄 수가 같은지 본다 — 2026-12-02 첫 적용 때 한 번이 덜 읽혀
    // 「사람이 읽음」이 418편에서 52편으로 줄어든 일이 있었다. 어긋나면 그날은 아무것도 숨기지 않는다.
    const again = await groups(ctx, "clientRequestPath", {
      datetime_geq: isoHoursAgo(from),
      datetime_lt: isoHoursAgo(to),
      clientRequestPath_like: "/article/%",
      ...extra,
    });
    if (Math.abs(again.length - rows.length) > Math.max(3, rows.length * 0.02)) {
      throw new Error(`같은 질의의 두 번 읽기가 어긋남(${rows.length}줄 대 ${again.length}줄)`);
    }
    for (const r of again) rows.push(r);
    for (const r of rows) {
      const slug = slugOf(r.key);
      if (slug) out.set(slug, (out.get(slug) || 0) + r.count);
    }
  }
  return out;
}

async function searchBotPerDay(ctx, fromHours, toHours) {
  const rows = await groups(ctx, "verifiedBotCategory", { datetime_geq: isoHoursAgo(fromHours), datetime_lt: isoHoursAgo(toHours) });
  const total = rows.filter((r) => /search engine/i.test(r.key || "")).reduce((s, r) => s + r.count, 0);
  return total / ((fromHours - toHours) / 24);
}

function gscZeroSet() {
  if (!existsSync(GSC_PATH)) return null;
  const seen = new Map();
  for (const line of readFileSync(GSC_PATH, "utf8").split(/\r?\n/).slice(1)) {
    const cells = line.split(",");
    const slug = slugOf((cells[0] || "").replace(/^https?:\/\/[^/]+/, ""));
    if (slug) seen.set(slug, Number(cells[2] || 0));
  }
  // 서치콘솔 내려받기에는 노출이 있었던 주소만 실린다 → 파일에 없으면 노출 0.
  return { has: (slug) => !seen.has(slug) || seen.get(slug) === 0, rows: seen.size };
}

async function main() {
  const today = kstToday();
  const control = readJson(CONTROL_PATH);
  const list = readJson(LIST_PATH);
  const articles = loadArticles();
  const hidden = new Set(Object.keys(list.slugs));
  const lines = [`# 검색 제외 하루 검토 — ${today}`, "", `- 실행: ${APPLY ? "적용" : "보기만(dry-run)"}`, `- 기사 ${articles.length}편 · 이미 검색 제외 ${hidden.size}편`];
  const stop = [];
  if (control.paused) stop.push("조절판 paused=true");

  let human = null;
  let ai = null;
  try {
    const ctx = await cloudflareContext();
    human = await pathCounts(ctx, { requestSource: "eyeball", verifiedBotCategory: "", clientCountryName: "KR", userAgentBrowser_in: HUMAN_BROWSERS, edgeResponseStatus: 200 });
    ai = new Map();
    for (const name of AI_READERS) {
      for (const [slug, n] of await pathCounts(ctx, { userAgent_like: `%${name}%` })) ai.set(slug, (ai.get(slug) || 0) + n);
    }
    const recent = await searchBotPerDay(ctx, 72, 0);
    const before = await searchBotPerDay(ctx, 72 + 14 * 24, 72);
    const ratio = before > 0 ? recent / before : 1;
    lines.push(`- 검색 봇 요청 하루 평균: 최근 3일 ${Math.round(recent)} · 그 앞 14일 ${Math.round(before)} (비율 ${ratio.toFixed(2)} · 멈춤선 ${control.guardDropRatio})`);
    if (hidden.size > 0 && ratio < control.guardDropRatio) stop.push(`검색 봇 요청이 앞 14일의 ${Math.round(ratio * 100)}%로 떨어짐`);
  } catch (e) {
    stop.push(`Cloudflare 기록을 못 읽음: ${String(e.message || e).slice(0, 160)}`);
  }

  const gsc = gscZeroSet();
  lines.push(`- 서치콘솔 파일: ${gsc ? `있음(노출 있는 주소 ${gsc.rows}개)` : "없음 — Cloudflare 기록만으로 판단"}`);

  const cutoff = new Date(Date.now() + 9 * 3600 * 1000 - control.minAgeDays * 86400 * 1000).toISOString().slice(0, 10);
  const why = { hidden: 0, young: 0, keep: 0, protectedKind: 0, read: 0, ai: 0, gsc: 0 };
  const eligible = [];
  // 숨긴 뒤에 다시 읽히기 시작한 글은 되살린다. 한 번 되살린 글은 다시 숨기지 않는다(왔다 갔다 방지).
  const restoredBefore = list.restored || {};
  const restore = [];
  if (human && ai) {
    for (const slug of hidden) {
      if ((human.get(slug) || 0) > 0 || (ai.get(slug) || 0) > 0) restore.push(slug);
    }
    for (const a of articles) {
      if (hidden.has(a.slug)) why.hidden += 1;
      else if (restoredBefore[a.slug]) why.read += 1;
      else if (a.publishedAt > cutoff) why.young += 1;
      else if (a.sponsor || a.correction || a.series) why.protectedKind += 1;
      else if (KEEP_CATEGORIES.has(a.category) || KEEP_TITLE.test(a.title)) why.keep += 1;
      else if ((human.get(a.slug) || 0) > 0) why.read += 1;
      else if ((ai.get(a.slug) || 0) > 0) why.ai += 1;
      else if (gsc && !gsc.has(a.slug)) why.gsc += 1;
      else eligible.push(a);
    }
  }
  const rank = (a) => {
    const i = FIRST_CATEGORIES.indexOf(a.category);
    return i < 0 ? FIRST_CATEGORIES.length : i;
  };
  eligible.sort((x, y) => rank(x) - rank(y) || x.publishedAt.localeCompare(y.publishedAt) || x.slug.localeCompare(y.slug));
  const picked = stop.length ? [] : eligible.slice(0, control.dailyMax);

  lines.push(
    `- 남긴 까닭: 90일 안 됨 ${why.young} · 제도·지원 글 ${why.keep} · 광고·정정·연재 ${why.protectedKind} · 사람이 읽음 ${why.read} · AI가 읽어 감 ${why.ai}${gsc ? ` · 서치콘솔 노출 있음 ${why.gsc}` : ""}`,
    `- 조건을 모두 만족한 글: ${eligible.length}편 · 오늘 처리 ${picked.length}편(하루 상한 ${control.dailyMax})`,
  );
  if (stop.length) lines.push("", "## 오늘은 멈춤", ...stop.map((s) => `- ${s}`));
  if (picked.length) {
    lines.push("", "## 오늘 검색 제외로 돌린 글", "", "| 발행일 | 분야 | 제목 | slug |", "|---|---|---|---|");
    for (const a of picked) lines.push(`| ${a.publishedAt} | ${a.category} | ${a.title.replace(/\|/g, "／")} | ${a.slug} |`);
  }
  if (restore.length) {
    lines.push("", "## 다시 읽혀서 되살린 글", "", ...restore.map((s) => `- ${s} (사람 ${human.get(s) || 0} · AI ${ai.get(s) || 0})`));
  }
  lines.push("", "되돌리기: `visibility/noindex.json` 에서 해당 slug 줄을 지우고 배포. 전체 멈춤: `visibility/control.json` 의 `paused` 를 true 로.", "");

  const report = lines.join("\n");
  console.log(report);
  if (!APPLY) return;
  for (const a of picked) list.slugs[a.slug] = { at: today, category: a.category };
  if (restore.length) {
    list.restored = restoredBefore;
    for (const slug of restore) {
      delete list.slugs[slug];
      list.restored[slug] = today;
    }
  }
  writeFileSync(LIST_PATH, JSON.stringify(list, null, 2) + "\n");
  mkdirSync(REPORT_DIR, { recursive: true });
  writeFileSync(join(REPORT_DIR, `${today}.md`), report);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
