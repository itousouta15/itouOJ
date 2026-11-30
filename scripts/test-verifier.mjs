import { after, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const directory = await mkdtemp(join(process.env.TEST_TMPDIR ?? tmpdir(), "itouoj-verifier-"));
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
after(async () => {
  await db.$disconnect();
  await rm(directory, { recursive: true, force: true });
});

let session;
const user = { userId: "u1", username: "u1", role: "USER" };
const verifier = { userId: "v1", username: "v1", role: "VERIFIER" };
const admin = { userId: "a1", username: "a1", role: "ADMIN" };
mock.module(new URL("../src/lib/db.ts", import.meta.url).href, { namedExports: { prisma: db } });
mock.module(new URL("../src/lib/auth.ts", import.meta.url).href, {
  namedExports: { getSession: async () => session },
});
const { POST: createRequest } = await import("../src/app/api/verify/problems/[id]/change-requests/route.ts");
const { POST: reviewRequest } = await import("../src/app/api/admin/testcase-requests/[id]/route.ts");
const { POST: verifyReport } = await import("../src/app/api/verify/reports/[id]/route.ts");
const { PATCH: adminReport } = await import("../src/app/api/admin/reports/[id]/route.ts");
const { POST: setRole } = await import("../src/app/api/admin/users/[id]/role/route.ts");
const { findReport, listReports } = await import("../src/lib/reportData.ts");

const ctx = (id) => ({ params: Promise.resolve({ id: String(id) }) });
const json = (payload) => ({
  method: "POST",
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(payload),
});
const caseOf = (input, output, extra = {}) => ({ input, output, isSample: false, subtaskIndex: null, ...extra });

let problemId;
beforeEach(async () => {
  await db.testCaseChangeRequest.deleteMany();
  await db.bugReport.deleteMany();
  await db.problem.deleteMany();
  await db.user.deleteMany();
  await db.user.createMany({
    data: [user, verifier, admin].map((u) => ({ id: u.userId, username: u.username, role: u.role })),
  });
  const problem = await db.problem.create({
    data: {
      title: "A+B",
      statement: "sum",
      problemCode: "z001",
      testCases: { create: [{ input: "1 2", output: "3", isSample: true, order: 1 }, { input: "5 5", output: "10", order: 2 }] },
    },
  });
  problemId = problem.id;
});

test("only verifiers can submit test case change requests", async () => {
  const payload = { note: "第二筆答案錯誤", testCases: [caseOf("1 2", "3", { isSample: true }), caseOf("5 5", "11")] };
  for (const s of [null, user, admin]) {
    session = s;
    const res = await createRequest(new Request("http://x/", json(payload)), ctx(problemId));
    assert.equal(res.status, 403);
  }
  session = verifier;
  const res = await createRequest(new Request("http://x/", json(payload)), ctx(problemId));
  assert.equal(res.status, 201);
  assert.equal(await db.testCaseChangeRequest.count({ where: { status: "PENDING" } }), 1);
});

test("rejects empty test cases and invalid subtask mapping", async () => {
  session = verifier;
  let res = await createRequest(new Request("http://x/", json({ note: "x", testCases: [] })), ctx(problemId));
  assert.equal(res.status, 400);
  res = await createRequest(
    new Request("http://x/", json({ note: "x", testCases: [caseOf("1", "1", { subtaskIndex: 0 })] })),
    ctx(problemId),
  );
  assert.equal(res.status, 400); // 這題沒有子題
});

test("admin approval replaces test cases once; verifier cannot approve", async () => {
  session = verifier;
  const created = await createRequest(
    new Request("http://x/", json({ note: "fix", testCases: [caseOf("5 5", "10"), caseOf("0 0", "0")] })),
    ctx(problemId),
  );
  const { id } = await created.json();
  let res = await reviewRequest(new Request("http://x/", json({ action: "approve" })), ctx(id));
  assert.equal(res.status, 403);
  session = admin;
  res = await reviewRequest(new Request("http://x/", json({ action: "approve", adminNote: "ok" })), ctx(id));
  assert.equal(res.status, 200);
  const cases = await db.testCase.findMany({ where: { problemId }, orderBy: { order: "asc" } });
  assert.deepEqual(cases.map((c) => c.input), ["5 5", "0 0"]);
  res = await reviewRequest(new Request("http://x/", json({ action: "approve" })), ctx(id));
  assert.equal(res.status, 409);
});

test("approval is refused when test cases changed after the request", async () => {
  session = verifier;
  const created = await createRequest(
    new Request("http://x/", json({ note: "fix", testCases: [caseOf("9", "9")] })),
    ctx(problemId),
  );
  const { id } = await created.json();
  await db.testCase.updateMany({ where: { problemId }, data: { output: "changed" } });
  session = admin;
  const res = await reviewRequest(new Request("http://x/", json({ action: "approve" })), ctx(id));
  assert.equal(res.status, 409);
  assert.equal((await db.testCaseChangeRequest.findUnique({ where: { id } })).status, "PENDING");
  assert.equal(await db.testCase.count({ where: { problemId } }), 2);
});

test("reject leaves test cases unchanged", async () => {
  session = verifier;
  const created = await createRequest(
    new Request("http://x/", json({ note: "fix", testCases: [caseOf("9", "9")] })),
    ctx(problemId),
  );
  const { id } = await created.json();
  session = admin;
  const res = await reviewRequest(new Request("http://x/", json({ action: "reject", adminNote: "不對" })), ctx(id));
  assert.equal(res.status, 200);
  assert.equal(await db.testCase.count({ where: { problemId } }), 2);
  assert.equal((await db.testCaseChangeRequest.findUnique({ where: { id } })).status, "REJECTED");
});

test("verifier resolves problem reports and the admin gives final approval", async () => {
  const report = await db.bugReport.create({
    data: { userId: "u1", category: "PROBLEM", title: "測資錯", description: "z001 第二筆答案不對" },
  });
  const other = await db.bugReport.create({
    data: { userId: "u1", category: "WEBSITE", title: "網站", description: "按鈕壞了" },
  });

  session = verifier;
  // 驗題者看得到題目回報，看不到其他類別
  assert.ok(await findReport(session, report.id));
  assert.equal(await findReport(session, other.id), null);
  assert.deepEqual((await listReports(session, {}, true)).reports.map((r) => r.id), [report.id]);

  let res = await verifyReport(
    new Request("http://x/", json({ action: "submit", note: "已確認並送出修改", expectedUpdatedAt: report.updatedAt.toISOString() })),
    ctx(other.id),
  );
  assert.equal(res.status, 404);

  res = await verifyReport(
    new Request("http://x/", json({ action: "claim", expectedUpdatedAt: report.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 200);
  let current = await db.bugReport.findUnique({ where: { id: report.id } });
  assert.equal(current.status, "IN_PROGRESS");

  res = await verifyReport(
    new Request("http://x/", json({ action: "submit", note: "", expectedUpdatedAt: current.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 400);

  res = await verifyReport(
    new Request("http://x/", json({ action: "submit", note: "已確認並送出修改", expectedUpdatedAt: current.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 200);
  current = await db.bugReport.findUnique({ where: { id: report.id } });
  assert.equal(current.status, "PENDING_APPROVAL");
  assert.equal(current.verifierNote, "已確認並送出修改");
  assert.equal(current.verifierId, "v1");

  // 送審後仍可修改說明、撤回；不能重複送審
  res = await verifyReport(
    new Request("http://x/", json({ action: "submit", note: "again", expectedUpdatedAt: current.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 409);
  res = await verifyReport(
    new Request("http://x/", json({ action: "update", note: "補充：第二筆答案應為 11", expectedUpdatedAt: current.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 200);
  current = await db.bugReport.findUnique({ where: { id: report.id } });
  assert.equal(current.status, "PENDING_APPROVAL");
  assert.equal(current.verifierNote, "補充：第二筆答案應為 11");
  res = await verifyReport(
    new Request("http://x/", json({ action: "withdraw", expectedUpdatedAt: current.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 200);
  current = await db.bugReport.findUnique({ where: { id: report.id } });
  assert.equal(current.status, "IN_PROGRESS");
  res = await verifyReport(
    new Request("http://x/", json({ action: "submit", note: "最終說明", expectedUpdatedAt: current.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 200);
  current = await db.bugReport.findUnique({ where: { id: report.id } });

  // 驗題者不能自己結案（admin API 需要管理員）
  res = await adminReport(
    new Request("http://x/", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RESOLVED", adminReply: "ok", expectedUpdatedAt: current.updatedAt.toISOString() }),
    }),
    ctx(report.id),
  );
  assert.equal(res.status, 403);

  session = admin;
  res = await adminReport(
    new Request("http://x/", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ status: "RESOLVED", adminReply: "核准", expectedUpdatedAt: current.updatedAt.toISOString() }),
    }),
    ctx(report.id),
  );
  assert.equal(res.status, 200);
  assert.equal((await db.bugReport.findUnique({ where: { id: report.id } })).status, "RESOLVED");
});

test("plain users cannot use verifier APIs or see problem reports of others", async () => {
  const report = await db.bugReport.create({
    data: { userId: "v1", category: "PROBLEM", title: "t", description: "d" },
  });
  session = user;
  assert.equal(await findReport(session, report.id), null);
  const res = await verifyReport(
    new Request("http://x/", json({ action: "claim", expectedUpdatedAt: report.updatedAt.toISOString() })),
    ctx(report.id),
  );
  assert.equal(res.status, 403);
});

test("admin can assign the verifier role", async () => {
  session = admin;
  const res = await setRole(new Request("http://x/", json({ role: "VERIFIER" })), ctx("u1"));
  assert.equal(res.status, 200);
  assert.equal((await db.user.findUnique({ where: { id: "u1" } })).role, "VERIFIER");
  session = verifier;
  assert.equal((await setRole(new Request("http://x/", json({ role: "ADMIN" })), ctx("u1"))).status, 403);
});

const fieldsOf = (extra = {}) => ({
  title: "A+B（修正）", statement: "計算兩數之和", difficulty: "easy", timeLimitMs: 2000, memoryLimitMb: 128, ...extra,
});

test("problem fields edited by a verifier only apply after admin approval", async () => {
  session = verifier;
  const created = await createRequest(
    new Request("http://x/", json({ note: "題敘錯字", fields: fieldsOf(), testCases: [caseOf("1 2", "3", { isSample: true })] })),
    ctx(problemId),
  );
  assert.equal(created.status, 201);
  const { id } = await created.json();
  assert.equal((await db.problem.findUnique({ where: { id: problemId } })).title, "A+B");
  session = admin;
  const res = await reviewRequest(new Request("http://x/", json({ action: "approve" })), ctx(id));
  assert.equal(res.status, 200);
  const problem = await db.problem.findUnique({ where: { id: problemId } });
  assert.equal(problem.title, "A+B（修正）");
  assert.equal(problem.timeLimitMs, 2000);
  assert.equal(problem.difficulty, "easy");
  assert.equal(await db.testCase.count({ where: { problemId } }), 1);
});

test("approval is refused when problem fields changed after the request", async () => {
  session = verifier;
  const created = await createRequest(
    new Request("http://x/", json({ note: "fix", fields: fieldsOf(), testCases: [caseOf("1 2", "3")] })),
    ctx(problemId),
  );
  const { id } = await created.json();
  await db.problem.update({ where: { id: problemId }, data: { statement: "管理員剛改過" } });
  session = admin;
  const res = await reviewRequest(new Request("http://x/", json({ action: "approve" })), ctx(id));
  assert.equal(res.status, 409);
  assert.equal((await db.problem.findUnique({ where: { id: problemId } })).title, "A+B");
});
