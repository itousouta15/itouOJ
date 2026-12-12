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
mock.module(new URL("../src/lib/auth.ts", import.meta.url).href, { namedExports: { getSession: async () => session } });
const analysisRoute = await import("../src/app/api/admin/submissions/[id]/analysis/route.ts");
const submissionRoute = await import("../src/app/api/submissions/[id]/route.ts");

let submissionId;
beforeEach(async () => {
  await db.submissionAnalysis.deleteMany();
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
