const origin = "https://oj.itousouta.me";
const levels = new Map([["easy", "簡單"], ["medium", "中等"], ["hard", "困難"]]);
const entities = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
const escape = (text) => text.replace(/[&<>"']/g, (character) => entities[character]);
export function createCatalogWorker(loadCatalog) {
  return {
  async fetch(request, env) {
    const url = new URL(request.url);
    const headers = {
      "Cache-Control": "no-store",
      ...(env?.STAGING === "false" ? {} : { "X-Robots-Tag": "noindex" }),
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'",
    };
    if (url.pathname !== "/" && url.pathname !== "/courses/competition") return new Response(request.method === "HEAD" ? null : "Not found", { status: 404, headers });
    if (!["GET", "HEAD"].includes(request.method)) return new Response(null, { status: 405, headers: { ...headers, Allow: "GET, HEAD" } });
    headers["Content-Type"] = "text/html; charset=utf-8";
    const query = (url.searchParams.get("q") ?? "").trim().slice(0, 100);
    const topic = url.searchParams.get("topic");
    const level = url.searchParams.get("level");
    const params = new URLSearchParams();
    if (query) params.set("q", query);
    if (topic && /^[a-z-]{1,30}$/.test(topic)) params.set("topic", topic);
    if (levels.has(level)) params.set("level", level);
    const requested = Number(url.searchParams.get("page"));
    if (Number.isSafeInteger(requested) && requested > 1) params.set("page", String(requested));
    let catalog;
    try {
      catalog = await loadCatalog(params, env);
    } catch (error) {
      console.error({ event: "competition_catalog_unavailable", reason: error instanceof Error ? error.message : "unknown" });
      return new Response(request.method === "HEAD" ? null : `<meta charset="utf-8"><title>比賽題庫暫時無法載入</title><p>比賽題庫暫時無法載入。</p><a href="${origin}/courses">查看正式站課程</a>`, { status: 503, headers });
    }
    if (request.method === "HEAD") return new Response(null, { headers });
    const { page, pages, lessons, matched, total } = catalog;
    const topics = new Map(catalog.topics.map(({ id, title }) => [id, title]));
    const path = url.pathname;
    const hrefFor = (pageNumber) => {
      const next = new URLSearchParams();
      if (query) next.set("q", query);
      if (topics.has(topic)) next.set("topic", topic);
      if (levels.has(level)) next.set("level", level);
      if (pageNumber > 1) next.set("page", String(pageNumber));
      return next.size ? `${path}?${escape(next.toString())}` : path;
    };
    const options = (entries, selected) => [...entries].map(([key, title]) =>
      `<option value="${escape(key)}"${selected === key ? " selected" : ""}>${escape(title)}</option>`).join("");
    const cards = lessons.map((entry) =>
      `<li><a href="${origin}/courses/practice/lessons/${entry.code}"><small>${entry.code} · ${escape(levels.get(entry.level))} · ${escape(topics.get(entry.topic))}</small><strong>${escape(entry.title)}</strong></a></li>`).join("");

    return new Response(`<!doctype html>
<html lang="zh-Hant"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>比賽題庫 · itouOJ Workers 預覽</title>
<style>
:root{color-scheme:dark;font-family:system-ui,sans-serif;background:#101421;color:#edf0fa}body{margin:0}main{max-width:68rem;margin:auto;padding:2rem 1rem}a{color:#a9ccff}h1{margin:.35rem 0}p,small{color:#b5bed4}form,li a{border:1px solid #36415b;border-radius:.7rem;background:#1b2336;padding:1rem}form,nav{display:flex;flex-wrap:wrap;align-items:end;gap:.8rem}input,select,button{font:inherit;padding:.45rem;color:inherit;background:#101421;border:1px solid #657493;border-radius:.3rem}label{display:grid;gap:.3rem}button{cursor:pointer}ul{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,19rem),1fr));gap:.65rem;padding:0;list-style:none}li a{display:block;text-decoration:none}li a:hover{border-color:#a9ccff}li strong{display:block;margin-top:.35rem}nav{justify-content:center;margin:1.5rem 0}footer{font-size:.9rem;color:#b5bed4}
</style></head><body><main>
<header><small>itouOJ${env?.STAGING === "false" ? "" : " · Workers staging"}</small><h1>比賽題庫</h1><p>搜尋歷屆競賽與競賽練習題，選擇題目後前往 itouOJ 正式站看教學。</p></header>
<form action="${path}" method="get" role="search"><label>題號、題名或方法<input name="q" type="search" maxlength="100" value="${escape(query)}"></label>
<label>主題<select name="topic"><option value="">所有主題</option>${options(topics, topic)}</select></label>
<label>難度<select name="level"><option value="">所有難度</option>${options(levels, level)}</select></label><button>搜尋</button><a href="${path}">清除</a></form>
<p>符合條件 ${matched} / ${total} 題</p>
${cards ? `<ul>${cards}</ul>` : "<p>沒有符合條件的題目。</p>"}
${pages > 1 ? `<nav aria-label="題庫分頁">${page > 1 ? `<a href="${hrefFor(page - 1)}">上一頁</a>` : ""}<span>第 ${page} / ${pages} 頁</span>${page < pages ? `<a href="${hrefFor(page + 1)}">下一頁</a>` : ""}</nav>` : ""}
<footer><a href="${origin}/courses">回正式站課程</a></footer>
</main></body></html>`, { headers });
  },
  };
}
