import { after, before, beforeEach, mock, test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import Database from "better-sqlite3";
import { PrismaBetterSqlite3 } from "@prisma/adapter-better-sqlite3";
import { PrismaClient } from "../src/generated/prisma/client.ts";

const directory = await mkdtemp(
  join(process.env.TEST_TMPDIR ?? tmpdir(), "itouoj-offline-"),
);
const filename = join(directory, "test.db");
const sqlite = new Database(filename);
const migrations = new URL("../prisma/migrations/", import.meta.url);
for (const entry of (await readdir(migrations, { withFileTypes: true }))
  .filter((entry) => entry.isDirectory())
  .sort((a, b) => a.name.localeCompare(b.name))) {
  sqlite.exec(
    await readFile(new URL(`${entry.name}/migration.sql`, migrations), "utf8"),
  );
}
sqlite.close();
const db = new PrismaClient({
  adapter: new PrismaBetterSqlite3({ url: `file:${filename}` }),
});
after(async () => {
  await db.$disconnect();
  await rm(directory, { recursive: true, force: true });
});

let session;
mock.module(new URL("../src/lib/db.ts", import.meta.url).href, {
  namedExports: { prisma: db },
});
mock.module(new URL("../src/lib/auth.ts", import.meta.url).href, {
  namedExports: { getSession: async () => session },
});
const { POST: upload } = await import(
  "../src/app/api/contests/[id]/offline-submissions/route.ts"
);

let contestId;
let problemIds;
const users = ["alice", "bob", "carol", "dave", "erin", "filler"];

before(async () => {
  for (const id of users) {
    await db.user.create({ data: { id, username: id } });
  }
  const problems = await Promise.all(
    ["A", "B"].map((label, i) =>
      db.problem.create({
        data: {
          title: `題目 ${label}`,
          statement: "x",
          problemCode: `z90${i}`,
          order: 9000 + i,
        },
      }),
    ),
  );
  problemIds = problems.map((p) => p.id);
  const now = Date.now();
  const contest = await db.contest.create({
    data: {
      title: "斷網賽",
      startTime: new Date(now - 60 * 60_000),
      endTime: new Date(now + 60 * 60_000),
      scoreMode: "IOI",
      problems: {
        create: problems.map((p, i) => ({
          problemId: p.id,
          label: String.fromCharCode(65 + i),
          order: i,
        })),
      },
    },
  });
  contestId = contest.id;
  for (const userId of users) {
    await db.contestParticipant.create({ data: { contestId, userId } });
  }
});

beforeEach(async () => {
  await db.submission.deleteMany();
});

const as = (userId) => {
  session = { userId, username: userId, role: "USER" };
};
const item = (clientKey, i = 0) => ({
  clientKey,
  problemId: problemIds[i % problemIds.length],
  language: "cpp",
  code: `int main(){return ${i};}`,
  submittedAt: new Date().toISOString(),
});
const send = (submissions) =>
  upload(
    new Request(`http://localhost/api/contests/${contestId}/offline-submissions`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ submissions }),
    }),
    { params: Promise.resolve({ id: String(contestId) }) },
  );

test("a batch larger than the per-user live-submission cap is accepted whole", async () => {
  as("alice");
  const batch = Array.from({ length: 5 }, (_, i) => item(`k${i}`, i));
  const res = await send(batch);
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  const body = await res.json();
  assert.equal(body.accepted, 5);
  assert.equal(body.duplicates, 0);
  assert.equal(
    await db.submission.count({ where: { userId: "alice", status: "PENDING" } }),
    5,
  );
});

test("re-uploading a batch that is still queued returns the same ids", async () => {
  as("bob");
  const batch = Array.from({ length: 4 }, (_, i) => item(`k${i}`, i));
  const first = await (await send(batch)).json();
  const res = await send(batch);
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  const again = await res.json();
  assert.equal(again.accepted, 0);
  assert.equal(again.duplicates, 4);
  const ids = (body) =>
    Object.fromEntries(body.results.map((r) => [r.clientKey, r.submissionId]));
  assert.deepEqual(ids(again), ids(first));
  assert.equal(await db.submission.count({ where: { userId: "bob" } }), 4);
});

test("only new submissions count against queue capacity", async () => {
  as("carol");
  await send([item("old1", 0), item("old2", 1)]);
  // 把全站佇列塞到只剩 1 個空位
  const pending = await db.submission.count({ where: { status: "PENDING" } });
  await db.submission.createMany({
    data: Array.from({ length: 99 - pending }, (_, i) => ({
      userId: "filler",
      problemId: problemIds[0],
      contestId,
      language: "cpp",
      code: String(i),
      status: "PENDING",
    })),
  });

  const res = await send([item("old1", 0), item("old2", 1), item("new1", 0)]);
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  const body = await res.json();
  assert.equal(body.accepted, 1);
  assert.equal(body.duplicates, 2);
});

test("a full queue rejects new work but still answers pure retries", async () => {
  as("dave");
  const sent = await (await send([item("a", 0), item("b", 1)])).json();
  const pending = await db.submission.count({ where: { status: "PENDING" } });
  await db.submission.createMany({
    data: Array.from({ length: 100 - pending }, (_, i) => ({
      userId: "filler",
      problemId: problemIds[0],
      contestId,
      language: "cpp",
      code: String(i),
      status: "PENDING",
    })),
  });

  const rejected = await send([item("a", 0), item("c", 0)]);
  assert.equal(rejected.status, 503);
  assert.equal(await db.submission.count({ where: { userId: "dave" } }), 2);

  const retry = await send([item("a", 0), item("b", 1)]);
  assert.equal(retry.status, 200);
  const body = await retry.json();
  assert.equal(body.duplicates, 2);
  assert.deepEqual(
    body.results.map((r) => r.submissionId).sort(),
    sent.results.map((r) => r.submissionId).sort(),
  );
});

test("a clientKey repeated inside one batch is stored once", async () => {
  as("erin");
  const res = await send([item("same", 0), item("same", 0)]);
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
  const body = await res.json();
  assert.equal(body.accepted, 1);
  assert.equal(body.duplicates, 1);
  assert.equal(await db.submission.count({ where: { userId: "erin" } }), 1);
});

test("clientKeys are scoped per user", async () => {
  as("alice");
  await send([item("shared", 0)]);
  as("bob");
  const body = await (await send([item("shared", 0)])).json();
  assert.equal(body.accepted, 1);
  assert.equal(body.duplicates, 0);
});
