import { copyFile, mkdir, writeFile } from "node:fs/promises";
import { documents, effective, googlePolicy, version } from "../src/services/account/documents.ts";
import { supportEmail } from "../src/services/account/contact.ts";

const out = "dist/legal";
const escape = (s) => s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;");
const pages = Object.entries(documents);
for (const [path, { title, sections }] of pages) {
  const nav = pages.map(([key, page]) =>
    `<a href="../${key}/"${key === path ? ' aria-current="page"' : ""}>${escape(page.title)}</a>`,
  ).join("\n");
  const body = sections.map(([heading, text], i) => {
    const number = path === "terms" ? `제${i + 1}조` : `${i + 1}.`;
    const link = text.includes("Limited Use")
      ? `<a href="${googlePolicy}">Google API 서비스 사용자 데이터 정책</a>` : "";
    return `<section><h2>${number} ${escape(heading)}</h2><p>${escape(text)}</p>${link}</section>`;
  }).join("\n");
  const request = path === "account-deletion"
    ? `<a class="request" href="mailto:${supportEmail}?subject=${encodeURIComponent("[DAYS] 계정 삭제 요청")}">계정 삭제 요청 메일 작성</a>` : "";
  await mkdir(`${out}/${path}`, { recursive: true });
  await writeFile(`${out}/${path}/index.html`, `<!doctype html>
<html lang="ko">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<title>${escape(title)} · DAYS</title>
<link rel="stylesheet" href="../legal.css">
</head>
<body>
<a class="skip" href="#main">본문 바로가기</a>
<header><strong>DAYS<span>.</span></strong><nav aria-label="서비스 안내">${nav}</nav></header>
<main id="main">
<h1>${escape(title)}</h1>
<p class="date">시행일 · ${escape(effective)}<br>문서 버전 · ${escape(version)}</p>
${request}
${body}
</main>
<footer>개발자 문의 · <a href="mailto:${supportEmail}">${supportEmail}</a></footer>
</body>
</html>\n`);
}
await copyFile("scripts/legal.css", out + "/legal.css");
for (const file of ["Pretendard-Regular.otf", "Pretendard-Bold.otf", "LICENSE.txt"])
  await copyFile("assets/" + file, out + "/" + file);
