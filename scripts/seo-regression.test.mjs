import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import vm from "node:vm";
import ts from "typescript";
import { build } from "esbuild";
import { createRequire } from "node:module";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { existsSync } from "node:fs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE_EXTENSIONS = new Set([".ts", ".tsx", ".js", ".jsx", ".mjs", ".md", ".html"]);
const PUBLIC_SOURCE_DIRS = ["src", "content", "public"];

async function loadReporterSeoText() {
  const source = await readFile(path.join(ROOT, "src/lib/reporter-seo.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(`(function (module, exports) { ${compiled}\n})(module, module.exports);`, { module });
  return module.exports.reporterSeoText;
}

async function loadSeoModule() {
  const source = await readFile(path.join(ROOT, "src/lib/seo.ts"), "utf8");
  const compiled = ts.transpileModule(source, {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;
  const module = { exports: {} };
  vm.runInNewContext(`(function (module, exports) { ${compiled}\n})(module, module.exports);`, { module });
  return module.exports;
}

async function sourceFiles(dir) {
  const entries = await readdir(dir, { withFileTypes: true });
  const nested = await Promise.all(entries.map(async (entry) => {
    const absolute = path.join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(absolute);
    return SOURCE_EXTENSIONS.has(path.extname(entry.name)) ? [absolute] : [];
  }));
  return nested.flat();
}

test("public source does not link to redirecting /policy URL", async () => {
  const files = (await Promise.all(PUBLIC_SOURCE_DIRS.map((dir) => sourceFiles(path.join(ROOT, dir))))).flat();
  const violations = [];
  // JSX/object literal 및 Markdown 내부 링크만 검사한다. /policy가 포함된 외부 출처 URL은 제외한다.
  const redirectingPolicyLinks = [
    /(?:href\s*=\s*|href\s*:\s*)[({\s]*["'`]\/policy(?=["'`#?])/g,
    /\]\(\/policy(?=[#?)])/g,
  ];

  for (const file of files) {
    const source = await readFile(file, "utf8");
    for (const pattern of redirectingPolicyLinks) {
      for (const match of source.matchAll(pattern)) {
        const line = source.slice(0, match.index).split("\n").length;
        violations.push(`${path.relative(ROOT, file)}:${line}:${match[0]}`);
      }
    }
  }

  assert.deepEqual(violations, []);
});

test("reporter SEO text is unique for each pagination page", async () => {
  const reporterSeoText = await loadReporterSeoText();
  const reporter = {
    name: "김테스트",
    role: "경제부 기자",
    beat: "경제를 취재합니다.",
    expertise: "공공 통계 분석",
  };
  const first = reporterSeoText(reporter, 1);
  const second = reporterSeoText(reporter, 2);

  assert.equal(first.title, "김테스트 경제부 기자");
  assert.ok(!first.description.includes("1페이지"));
  assert.equal(second.title, "김테스트 경제부 기자 (2페이지)");
  assert.match(second.description, /경제부 기자 기사 목록 2페이지 —/);
  assert.notEqual(first.description, second.description);
});

test("reporter metadata maps canonical and Open Graph URL to the same page path", async () => {
  const source = await readFile(path.join(ROOT, "src/components/ReporterPage.tsx"), "utf8");
  assert.match(source, /alternates:\s*\{\s*canonical:\s*path\s*\}/);
  assert.match(source, /openGraph:\s*\{[\s\S]*?url:\s*path\s*,/);
  assert.match(source, /openGraph:\s*\{[\s\S]*?title\s*,[\s\S]*?description\s*,/);
});

test("article SEO excludes editorial disclosures from snippet candidates", async () => {
  const { articleContentBlocks, bodyWithoutEditorialDisclosures, metaDescription } = await loadSeoModule();
  const body = [
    "독자가 먼저 알아야 할 핵심 사실을 설명한다.",
    "## 취재·이해관계 안내",
    "운영사는 모두일보 발행인이 관여하는 회사다. 이 문장은 검색 설명문 후보가 아니다.",
    "## 실제 이용 경험",
    "이용자가 현장에서 확인한 장점과 한계를 함께 설명한다.",
  ];

  const blocks = articleContentBlocks(body);
  assert.deepEqual(JSON.parse(JSON.stringify(blocks)), [
    { kind: "content", text: body[0] },
    { kind: "disclosure", title: "취재·이해관계 안내", paragraphs: [body[2]] },
    { kind: "content", text: body[3] },
    { kind: "content", text: body[4] },
  ]);
  assert.deepEqual(Array.from(bodyWithoutEditorialDisclosures(body)), [body[0], body[3], body[4]]);

  const description = metaDescription({ summary: "핵심 서비스의 실제 이용 경험을 확인했다.", body });
  assert.ok(description.includes("핵심 사실"));
  assert.ok(description.includes("실제 이용 경험"));
  assert.ok(!description.includes("발행인이 관여"));
});

test("ordinary stakeholder headings stay in article content", async () => {
  const { articleContentBlocks } = await loadSeoModule();
  const body = ["## 이해관계자", "정책 참여 기관의 역할을 설명한다."];
  assert.deepEqual(JSON.parse(JSON.stringify(articleContentBlocks(body))), [
    { kind: "content", text: body[0] },
    { kind: "content", text: body[1] },
  ]);
});

test("legacy one-line disclosure is an aside and stays out of a long summary description", async () => {
  const { articleContentBlocks, bodyWithoutEditorialDisclosures, metaDescription } = await loadSeoModule();
  const disclosure =
    "[이해관계 고지] 인사책을 운영하는 브리찌는 모두일보 발행인이 관여하는 회사입니다.";
  const article = {
    summary:
      "중소기업용 서비스가 안드로이드와 웹에 이어 아이폰까지 지원 범위를 넓혔다. 운영사는 핵심 기능을 사용자 수 제한 없이 무료로 제공한다고 안내한다. 인사책 운영사는 모두일보 발행인이 관여하는 회사다.",
    body: [disclosure, "아이폰용 앱은 앱스토어에서 무료로 내려받을 수 있다."],
  };

  assert.deepEqual(JSON.parse(JSON.stringify(articleContentBlocks(article.body))), [
    {
      kind: "disclosure",
      title: "이해관계 고지",
      paragraphs: ["인사책을 운영하는 브리찌는 모두일보 발행인이 관여하는 회사입니다."],
    },
    { kind: "content", text: article.body[1] },
  ]);
  assert.deepEqual(Array.from(bodyWithoutEditorialDisclosures(article.body)), [article.body[1]]);
  const description = metaDescription(article);
  assert.ok(description.includes("아이폰"));
  assert.ok(!description.includes("모두일보 발행인"));
});

test("rendered editorial notice stays visible inside a supported snippet-exclusion element", async () => {
  const result = await build({
    entryPoints: [path.join(ROOT, "src/components/ArticleBody.tsx")],
    absWorkingDir: ROOT, bundle: true, write: false, platform: "node", format: "cjs",
    packages: "external", jsx: "automatic",
  });
  const module = { exports: {} };
  new Function("require", "module", "exports", result.outputFiles[0].text)(createRequire(import.meta.url), module, module.exports);
  const html = renderToStaticMarkup(createElement(module.exports.ArticleBody, { body: [
    "독자에게 제공하는 본문이다.", "## 취재·이해관계 안내", "발행인이 관여한 회사임을 공개한다.",
    "## 다음 본문", "고지 다음의 일반 본문은 검색 대상이다.",
  ] }));
  assert.match(html, /<aside\b/);
  assert.match(html, /<(?:div|span|section)\b[^>]*data-nosnippet=""[^>]*>[\s\S]*취재·이해관계 안내[\s\S]*발행인이 관여한 회사/);
  assert.doesNotMatch(html, /<h[1-6][^>]*>취재·이해관계 안내/);
  assert.match(html, /<\/aside>[\s\S]*고지 다음의 일반 본문/);
  assert.doesNotMatch(html, /hidden|display:none/);
});

test("short summaries cannot expand into unbounded or duplicate meta descriptions", async () => {
  const { metaDescription } = await loadSeoModule();
  const summary = "지원사업 신청을 접수한다.";
  const result = metaDescription({ summary, body: [summary, "지원 자격과 신청 방법을 상세히 안내하며 ".repeat(40) + "마감 전에 확인해야 한다."] });
  assert.equal(result.split(summary).length - 1, 1);
  assert.ok(Array.from(result).length <= 175, `description length ${Array.from(result).length}`);
  assert.ok(result.startsWith(summary));
});

test("meta description does not ingest images or unbulleted source notes", async () => {
  const { metaDescription } = await loadSeoModule();
  const result = metaDescription({ summary: "사업 안내다.", body: [
    "![기사 이미지](/stock/example.jpg)", "## 출처 메모", "기관: https://example.com/source",
  ] });
  assert.equal(result, "사업 안내다.");
});

test("exported articles use one description across standard, portal and social metadata", {
  skip: !existsSync(path.join(ROOT, "out/article")),
}, async () => {
  const failures = [];
  let checked = 0;
  for (const entry of await readdir(path.join(ROOT, "out/article"), { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const file = path.join(ROOT, "out/article", entry.name, "index.html");
    if (!existsSync(file)) continue;
    const html = await readFile(file, "utf8");
    const tags = [...html.matchAll(/<meta\b[^>]*>/gi)].map(([tag]) => tag);
    const content = (selector) => tags.find((tag) => selector.test(tag))?.match(/\bcontent="([^"]*)"/)?.[1];
    const standard = content(/\bname="description"/);
    const descriptions = [
      content(/\bitemprop="description"/i), content(/\bproperty="og:description"/),
      content(/\bname="twitter:description"/),
    ];
    if (!standard || descriptions.some((value) => value !== standard)) failures.push(entry.name);
    checked++;
  }
  assert.ok(checked > 0, "article export must not be empty");
  assert.equal(failures.length, 0, `${failures.length} inconsistent articles; examples: ${failures.slice(0, 3).join(", ")}`);
});

test("news-sitemap route keeps Google News 48-hour build window and filters hidden slugs", async () => {
  const source = await readFile(path.join(ROOT, "src/app/news-sitemap.xml/route.ts"), "utf8");
  assert.match(source, /const\s+WINDOW\s*=\s*48\s*\*\s*60\s*\*\s*60\s*\*\s*1000\s*;/);
  assert.match(source, /!isSearchHidden\(a\.slug\)/);
});

test("exported sitemaps split articles by descending month, sort newest-first, and exclude internal test slug", {
  skip: !existsSync(path.join(ROOT, "out/sitemap.xml")),
}, async () => {
  const indexXml = await readFile(path.join(ROOT, "out/sitemap.xml"), "utf8");
  const locs = [...indexXml.matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, loc]) => loc);
  const monthLocs = locs.filter((loc) => /\/sitemap-articles\/\d{4}-\d{2}\/sitemap\.xml$/.test(loc));
  assert.ok(monthLocs.length >= 1, "monthly article sitemaps must be listed in sitemap.xml");
  const months = monthLocs.map((loc) => loc.match(/\/sitemap-articles\/(\d{4}-\d{2})\/sitemap\.xml$/)[1]);
  assert.deepEqual(months, [...months].sort().reverse(), "monthly sitemaps must be ordered newest-first");

  const newestMonthFile = path.join(ROOT, "out/sitemap-articles", months[0], "sitemap.xml");
  const newestXml = await readFile(newestMonthFile, "utf8");
  const lastmods = [...newestXml.matchAll(/<lastmod>([^<]+)<\/lastmod>/g)].map(([, iso]) => Date.parse(iso));
  assert.ok(lastmods.length > 0, "newest monthly sitemap must have entries");
  for (let i = 1; i < lastmods.length; i++) {
    assert.ok(lastmods[i - 1] >= lastmods[i], "article sitemap entries must be ordered newest-first");
  }

  for (const m of months) {
    const xml = await readFile(path.join(ROOT, "out/sitemap-articles", m, "sitemap.xml"), "utf8");
    assert.ok(!xml.includes("2026-06-30-agent-publishing-test"), "internal test slug must not appear in article sitemaps");
  }
});

test("exported 404 page does not inherit homepage title or duplicate description", {
  skip: !existsSync(path.join(ROOT, "out/404.html")),
}, async () => {
  const html = await readFile(path.join(ROOT, "out/404.html"), "utf8");
  assert.match(html, /<title>페이지를 찾을 수 없습니다 \| 모두일보<\/title>/);
  assert.doesNotMatch(html, /<meta\s+name="description"/i);
  const robotsMatches = [...html.matchAll(/<meta\s+name="robots"\s+content="([^"]*)"/gi)];
  assert.equal(robotsMatches.length, 1, `expected single robots meta on 404, got ${robotsMatches.length}`);
  assert.equal(robotsMatches[0][1], "noindex");
});

test("exported topic hubs, sitemap-pages focus, RSS media tags, and home ItemList are intact", {
  skip: !existsSync(path.join(ROOT, "out/sitemap-pages.xml")),
}, async () => {
  const pagesXml = await readFile(path.join(ROOT, "out/sitemap-pages.xml"), "utf8");
  assert.ok(pagesXml.includes("https://modooilbo.com/topic/"), "sitemap-pages must include /topic/");
  assert.ok(pagesXml.includes("https://modooilbo.com/topic/nara-bids/"), "sitemap-pages must include topic hubs");
  assert.ok(!pagesXml.includes("/page/2/"), "sitemap-pages must exclude paginated /page/2+ archive bloat");

  const hubHtml = await readFile(path.join(ROOT, "out/topic/nara-bids/index.html"), "utf8");
  assert.match(hubHtml, /"CollectionPage"/);
  assert.match(hubHtml, /"ItemList"/);
  assert.ok(hubHtml.includes("https://modooilbo.com/topic/nara-bids/"));

  const rssXml = await readFile(path.join(ROOT, "out/rss.xml"), "utf8");
  assert.ok(rssXml.includes("<media:content "), "rss.xml must emit media:content tags");
  assert.ok(rssXml.includes("<media:thumbnail "), "rss.xml must emit media:thumbnail tags");

  const homeHtml = await readFile(path.join(ROOT, "out/index.html"), "utf8");
  assert.ok(homeHtml.includes('"@id":"https://modooilbo.com/#latest-news"'), "homepage JSON-LD must include latest-news ItemList");
});
