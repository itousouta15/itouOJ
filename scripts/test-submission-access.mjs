// 用真正的 getSession 驗證：主站把管理員降權後，仍看得到他人的提交程式碼，
// 但一般使用者看不到，而且其他管理權限沒有跟著放寬。
import { after, before, mock, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { SignJWT } from "jose";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const SECRET = "test-main-site-secret-0123456789abcdef";
process.env.AUTH_SECRET = SECRET;
process.env.OJ_ADMIN_HOST = "admin.example.test";

const directory = await mkdtemp(join(process.env.TEST_TMPDIR ?? tmpdir(), "itouoj-access-"));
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

let token;
mock.module(new URL("../src/lib/db.ts", import.meta.url).href, { namedExports: { prisma: db } });
mock.module("next/headers", {
  namedExports: {
    cookies: async () => ({
      get: (name) => (name === "oj_session" && token ? { value: token } : undefined),
    }),
    headers: async () => new Headers({ host: "oj.example.test" }),
  },
});
const { getSession } = await import("../src/lib/auth.ts");
const { GET } = await import("../src/app/api/submissions/[id]/route.ts");

const CODE = "int main() { return 0; }";
let practiceId;
let contestSubmissionId;

before(async () => {
  for (const [id, role] of [["root", "ADMIN"], ["alice", "USER"], ["bob", "USER"]]) {
    await db.user.create({ data: { id, username: id, role } });
  }
  const problem = await db.problem.create({
    data: { title: "題目", statement: "x", problemCode: "z900", order: 9000 },
  });
  const now = Date.now();
  const contest = await db.contest.create({
    data: {
      title: "進行中的比賽",
      startTime: new Date(now - 3_600_000),
      endTime: new Date(now + 3_600_000),
    },
  });
  const data = {
    userId: "alice", problemId: problem.id, language: "cpp", code: CODE,
    status: "CE", compileError: "alice.cpp: error",
  };
  practiceId = (await db.submission.create({ data })).id;
  contestSubmissionId = (await db.submission.create({ data: { ...data, contestId: contest.id } })).id;
});

async function view(user, id, { requireHost = true, query = "" } = {}) {
  process.env.OJ_ADMIN_REQUIRE_HOST = requireHost ? "1" : "0";
  token = user && (await new SignJWT({ userId: user, sessionVersion: 0 })
    .setProtectedHeader({ alg: "HS256" })
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(SECRET)));
  const response = await GET(new Request(`https://oj.example.test/api/submissions/${id}${query}`), {
    params: Promise.resolve({ id: String(id) }),
  });
  return response.json();
}

test("管理員在主站看得到他人的程式碼與編譯錯誤", async () => {
  for (const requireHost of [true, false]) {
    const body = await view("root", practiceId, { requireHost });
    assert.equal(body.code, CODE);
    assert.equal(body.compileError, "alice.cpp: error");
  }
});

test("管理員看得到進行中比賽的提交", async () => {
  assert.equal((await view("root", contestSubmissionId)).code, CODE);
  const status = await view("root", contestSubmissionId, { query: "?view=status" });
  assert.equal(status.hidden, undefined);
  assert.equal(status.status, "CE");
});

test("其他使用者與訪客看不到程式碼，比賽中的提交整筆隱藏", async () => {
  for (const user of ["bob", null]) {
    const body = await view(user, practiceId);
    assert.equal(body.code, null);
    assert.equal(body.compileError, null);
    assert.equal((await view(user, contestSubmissionId)).hidden, true);
    assert.equal((await view(user, contestSubmissionId, { query: "?view=status" })).hidden, true);
  }
});

test("本人看得到自己的程式碼", async () => {
  assert.equal((await view("alice", practiceId)).code, CODE);
});

test("主站的管理員 session 仍是 USER，其他管理功能沒有放寬", async () => {
  await view("root", practiceId);
  assert.equal((await getSession()).role, "USER");
});
