import { after, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const directory = await mkdtemp(join(process.env.TEST_TMPDIR ?? tmpdir(), "itouoj-analysis-"));
const filename = join(directory, "test.db");
const sqlite = new Database(filename);
const migrations = new URL("../prisma/migrations/", import.meta.url);
for (const entry of (await readdir(migrations, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .sort((a, b) => a.name.localeCompare(b.name))) {
  sqlite.exec(await readFile(new URL(`${entry.name}/migration.sql`, migrations), "utf8"));
}
sqlite.close();
const db = new PrismaClient({ adapter: new PrismaBetterSqlite3({ url: `file:${filename}` }) });
after(async () => { await db.$disconnect(); await rm(directory, { recursive: true, force: true }); });

let session;
const alice = { userId: "alice", username: "alice", role: "USER" };
const bob = { userId: "bob", username: "bob", role: "USER" };
const verifier = { userId: "ver", username: "ver", role: "VERIFIER" };
const admin = { userId: "admin", username: "admin", role: "ADMIN" };
mock.module(new URL("../src/lib/db.ts", import.meta.url).href, { namedExports: { prisma: db } });
mock.module(new URL("../src/lib/auth.ts", import.meta.url).href, { namedExports: { getSession: async () => session, getAnalysisSession: async () => session } });
const analysisRoute = await import("../src/app/api/submissions/[id]/analysis/route.ts");
const settingsRoute = await import("../src/app/api/admin/ai-settings/route.ts");
const { loadAiKeys } = await import("../src/lib/aiSettings.ts");
const { clearModelCache } = await import("../src/lib/aiAnalysis.ts");
const submissionRoute = await import("../src/app/api/submissions/[id]/route.ts");

let submissionId;
beforeEach(async () => {
  await db.submissionAnalysis.deleteMany();
  await db.aiSettings.deleteMany();
  clearModelCache();
  await db.submission.deleteMany();
  await db.problem.deleteMany();
  await db.user.deleteMany();
  await db.user.createMany({ data: [alice, bob, verifier, admin].map((u) => ({ id: u.userId, username: u.username, role: u.role })) });
  const problem = await db.problem.create({ data: { title: "P", statement: "s", difficulty: "easy" } });
  const submission = await db.submission.create({ data: { userId: "alice", problemId: problem.id, language: "python", code: "print(1)", status: "WA" } });
  submissionId = submission.id;
  globalThis.__ojRateLimit?.clear();
});

const ctx = () => ({ params: Promise.resolve({ id: String(submissionId) }) });
const adminReq = (method, body) => new Request("http://localhost:3000/api/admin/x", {
  method,
  headers: { host: "localhost:3000", origin: "http://localhost:3000", "sec-fetch-site": "same-origin", "content-type": "application/json" },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const viewAs = async (user) => {
  session = user;
  const res = await submissionRoute.GET(new Request(`http://localhost:3000/api/submissions/${submissionId}`), ctx());
  return res.json();
};

test("only ADMIN can use the analysis routes", async () => {
  for (const user of [alice, verifier, undefined]) {
    session = user;
    assert.equal((await analysisRoute.GET(adminReq("GET"), ctx())).status, 403);
    assert.equal((await analysisRoute.PUT(adminReq("PUT", { content: "x", model: "m" }), ctx())).status, 403);
    assert.equal((await analysisRoute.PATCH(adminReq("PATCH", { action: "publish" }), ctx())).status, 403);
    assert.equal((await analysisRoute.DELETE(adminReq("DELETE"), ctx())).status, 403);
  }
  assert.equal(await db.submissionAnalysis.count(), 0);
});

test("mutations reject cross-origin requests", async () => {
  session = admin;
  const req = new Request("http://localhost:3000/api/admin/x", {
    method: "PUT",
    headers: { host: "localhost:3000", origin: "https://evil.example", "content-type": "application/json" },
    body: JSON.stringify({ content: "x", model: "m" }),
  });
  assert.equal((await analysisRoute.PUT(req, ctx())).status, 403);
});

test("a draft is hidden from the owner until an admin publishes it", async () => {
  session = admin;
  assert.equal((await analysisRoute.PUT(adminReq("PUT", { content: "## 總評\n錯在第 3 行", model: "m1" }), ctx())).status, 200);
  assert.equal((await viewAs(alice)).analysis, null);
  assert.equal((await viewAs(admin)).analysis, null);

  session = admin;
  assert.equal((await analysisRoute.PATCH(adminReq("PATCH", { action: "publish" }), ctx())).status, 200);
  const seen = await viewAs(alice);
  assert.equal(seen.analysis.content, "## 總評\n錯在第 3 行");
  assert.equal(seen.analysis.model, "m1");
  assert.equal("status" in seen.analysis, false);
  assert.equal((await viewAs(admin)).analysis.content, seen.analysis.content);
  assert.equal((await viewAs(bob)).analysis, null);
  assert.equal((await viewAs(bob)).code, null);
});

test("editing a published analysis returns it to draft; unpublish hides it", async () => {
  session = admin;
  await analysisRoute.PUT(adminReq("PUT", { content: "v1", model: "m" }), ctx());
  await analysisRoute.PATCH(adminReq("PATCH", { action: "publish" }), ctx());
  assert.equal((await viewAs(alice)).analysis.content, "v1");
  session = admin;
  await analysisRoute.PUT(adminReq("PUT", { content: "v2", model: "m" }), ctx());
  assert.equal((await viewAs(alice)).analysis, null);
  session = admin;
  await analysisRoute.PATCH(adminReq("PATCH", { action: "publish" }), ctx());
  assert.equal((await viewAs(alice)).analysis.content, "v2");
  session = admin;
  await analysisRoute.PATCH(adminReq("PATCH", { action: "unpublish" }), ctx());
  assert.equal((await viewAs(alice)).analysis, null);
});

test("validation, missing rows and deletion", async () => {
  session = admin;
  assert.equal((await analysisRoute.PUT(adminReq("PUT", { content: "  ", model: "m" }), ctx())).status, 400);
  assert.equal((await analysisRoute.PUT(adminReq("PUT", { content: "x".repeat(30_001), model: "m" }), ctx())).status, 400);
  assert.equal((await analysisRoute.PATCH(adminReq("PATCH", { action: "publish" }), ctx())).status, 404);
  assert.equal((await analysisRoute.PATCH(adminReq("PATCH", { action: "nope" }), ctx())).status, 400);
  const missing = { params: Promise.resolve({ id: "999999" }) };
  assert.equal((await analysisRoute.PUT(adminReq("PUT", { content: "x", model: "m" }), missing)).status, 404);
  await analysisRoute.PUT(adminReq("PUT", { content: "x", model: "m" }), ctx());
  assert.equal((await analysisRoute.DELETE(adminReq("DELETE"), ctx())).status, 200);
  assert.equal(await db.submissionAnalysis.count(), 0);
});

// ── AI 設定與按下「分析」才執行 ───────────────────────────────────────────
const realFetch = globalThis.fetch;
let providerCalls = [];
function fakeProviders() {
  providerCalls = [];
  globalThis.fetch = async (url, init) => {
    providerCalls.push({ url: String(url), init });
    const u = String(url);
    if (u.startsWith("https://api.anthropic.com/v1/models")) return Response.json({ data: [{ id: "claude-test-1", display_name: "Claude Test" }] });
    if (u.startsWith("https://api.openai.com/v1/models")) return Response.json({ data: [{ id: "gpt-test" }, { id: "text-embedding-x" }, { id: "whisper-1" }] });
    if (u === "https://api.anthropic.com/v1/messages") return Response.json({ content: [{ type: "text", text: "## 總評\nAI 結果" }] });
    if (u === "https://api.openai.com/v1/chat/completions") return Response.json({ choices: [{ message: { content: "## 總評\nOpenAI 結果" } }] });
    throw new Error(`unexpected fetch ${u}`);
  };
}
after(() => { globalThis.fetch = realFetch; });

const KEY = "sk-ant-test-1234567890abcdefghij";
const putSettings = (body) => settingsRoute.PUT(adminReq("PUT", body));

test("AI settings: only ADMIN, keys are stored encrypted and never returned", async () => {
  for (const user of [alice, verifier, undefined]) {
    session = user;
    assert.equal((await settingsRoute.GET()).status, 403);
    assert.equal((await putSettings({ anthropicKey: KEY })).status, 403);
  }
  session = admin;
  fakeProviders();
  const res = await putSettings({ anthropicKey: KEY });
  assert.equal(res.status, 200);
  const text = await res.text();
  assert.equal(text.includes(KEY), false);
  const body = JSON.parse(text);
  assert.equal(body.providers.anthropic.configured, true);
  assert.equal(body.providers.anthropic.hint, "…ghij");
  assert.equal(body.providers.openai.configured, false);
  assert.deepEqual(body.models.map((m) => m.value), ["anthropic:claude-test-1"]);
  const row = await db.aiSettings.findUnique({ where: { id: 1 } });
  assert.match(row.anthropicKey, /^v1:/);
  assert.equal(row.anthropicKey.includes(KEY), false);
  assert.equal((await loadAiKeys()).keys.anthropic, KEY);
  assert.equal((await putSettings({ anthropicKey: "short" })).status, 400);
  assert.equal((await putSettings({ anthropicKey: null })).status, 200);
  assert.equal((await loadAiKeys()).keys.anthropic, undefined);
});

test("OpenAI model list drops non-chat models", async () => {
  session = admin;
  fakeProviders();
  const body = await (await putSettings({ openaiKey: "sk-openai-test-1234567890abcdef" })).json();
  assert.deepEqual(body.models.map((m) => m.value), ["openai:gpt-test"]);
});

test("AI settings stay readable when a provider hangs", async () => {
  session = admin;
  fakeProviders();
  await putSettings({ openaiKey: "sk-openai-test-1234567890abcdef" });
  await putSettings({ anthropicKey: KEY });
  const answered = globalThis.fetch;
  // Anthropic 永遠不回應，只在逾時訊號觸發時失敗；OpenAI 照常回應。
  globalThis.fetch = (url, init) => String(url).startsWith("https://api.anthropic.com/v1/models")
    ? new Promise((_, reject) => init.signal.addEventListener("abort", () => reject(init.signal.reason)))
    : answered(url, init);
  clearModelCache();
  // AbortSignal.timeout 的計時器不會讓事件迴圈保持運作，假的 fetch 又沒有連線
  // 撐著；沒有這個計時器，Node 會在逾時前判定無事可做，直接取消這個測試。
  const keepAlive = setInterval(() => {}, 1_000);
  const started = Date.now();
  let res;
  try {
    res = await settingsRoute.GET();
  } finally {
    clearInterval(keepAlive);
  }
  const elapsed = Date.now() - started;
  assert.equal(res.status, 200);
  assert.ok(elapsed < 4_500, `AI settings took ${elapsed}ms; the admin console gives up after 5s`);
  const body = await res.json();
  assert.deepEqual(body.models.map((m) => m.value), ["openai:gpt-test"]);
  assert.deepEqual(body.errors, ["Anthropic 模型清單查詢逾時，請稍後重新整理"]);
  assert.equal(body.providers.anthropic.configured, true);
});

test("analysis runs only when an admin presses it, and saves a draft", async () => {
  session = admin;
  fakeProviders();
  await putSettings({ anthropicKey: KEY });
  providerCalls.length = 0;
  // 開頁讀取不會呼叫模型
  const got = await (await analysisRoute.GET(adminReq("GET"), ctx())).json();
  assert.equal(got.analysis, null);
  assert.equal(got.models.length, 1);
  assert.equal(providerCalls.some((c) => c.url.includes("/messages")), false);

  for (const user of [alice, verifier, undefined]) {
    session = user;
    assert.equal((await analysisRoute.POST(adminReq("POST", { model: "anthropic:claude-test-1" }), ctx())).status, 403);
  }
  assert.equal(providerCalls.some((c) => c.url.includes("/messages")), false);

  session = admin;
  const res = await analysisRoute.POST(adminReq("POST", { model: "anthropic:claude-test-1" }), ctx());
  assert.equal(res.status, 200);
  const { analysis } = await res.json();
  assert.equal(analysis.status, "DRAFT");
  assert.equal(analysis.model, "claude-test-1");
  const call = providerCalls.find((c) => c.url.endsWith("/v1/messages"));
  assert.equal(call.init.headers["x-api-key"], KEY);
  assert.match(JSON.parse(call.init.body).messages[0].content, /print\(1\)/);
  assert.equal((await viewAs(alice)).analysis, null);
});

test("generate rejects models outside the available list and missing keys", async () => {
  session = admin;
  fakeProviders();
  assert.equal((await analysisRoute.POST(adminReq("POST", { model: "anthropic:claude-test-1" }), ctx())).status, 400);
  await putSettings({ anthropicKey: KEY });
  assert.equal((await analysisRoute.POST(adminReq("POST", { model: "anthropic:evil-model" }), ctx())).status, 400);
  assert.equal(providerCalls.some((c) => c.url.endsWith("/v1/messages")), false);
});

test("generation is rate limited per admin", async () => {
  session = admin;
  fakeProviders();
  await putSettings({ anthropicKey: KEY });
  let last;
  for (let i = 0; i < 21; i++) last = await analysisRoute.POST(adminReq("POST", { model: "anthropic:claude-test-1" }), ctx());
  assert.equal(last.status, 429);
});

test("submission API tells only admins they can manage analysis", async () => {
  assert.equal((await viewAs(alice)).canManageAnalysis, false);
  assert.equal((await viewAs(admin)).canManageAnalysis, true);
});
