import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, readdir } from "node:fs/promises";
import Database from "better-sqlite3";
import { buildSql, PLACEHOLDER } from "./build-statement-explanations.mjs";

const root = new URL("../", import.meta.url);
const read = (path) => readFile(new URL(path, root), "utf8");
const NAME = "20261225000000_explain_samples_e007_e030";
const sql = await read(`prisma/migrations/${NAME}/migration.sql`);
const items = JSON.parse(
  await read("scripts/fixtures/statement-explanations/e007-e030.json"),
);
const folders = (
  await readdir(new URL("prisma/migrations/", root), { withFileTypes: true })
)
  .filter((entry) => entry.isDirectory() && entry.name < NAME)
  .map((entry) => entry.name)
  .sort();
const schema = await Promise.all(
  folders.map((name) => read(`prisma/migrations/${name}/migration.sql`)),
);

const original = (p) =>
  `## 題目描述\n\n${p.anchor}\n\n## 範例\n\n${PLACEHOLDER}`;
function seeded(change = (row) => row) {
  const db = new Database(":memory:");
  for (const step of schema) db.exec(step);
  items.forEach((p, i) => {
    const row = change({
      code: p.code,
      statement: original(p),
      input: `${p.sampleInput}\n`,
    });
    const { lastInsertRowid: id } = db
      .prepare(
        `INSERT INTO "Problem" ("title","statement","type","problemCode","order") VALUES (?,?,'PROGRAMMING',?,?)`,
      )
      .run(p.code, row.statement, row.code, 9000 + i);
    db.prepare(
      `INSERT INTO "TestCase" ("problemId","input","output","isSample") VALUES (?,?,'x',1)`,
    ).run(id, row.input);
  });
  return db;
}
const statements = (db) =>
  db.prepare(`SELECT "statement" FROM "Problem" ORDER BY "order"`).pluck().all();

test("migration matches its source data", () => {
  assert.equal(sql.replaceAll("\r", ""), buildSql(items));
});

test("every untouched statement gets its explanation, once", () => {
  const db = seeded();
  db.exec(sql);
  const once = statements(db);
  once.forEach((text, i) => {
    assert.equal(text, original(items[i]).replace(PLACEHOLDER, () => items[i].explanation));
  });
  db.exec(sql);
  assert.deepEqual(statements(db), once);
});

test("CRLF samples still match", () => {
  const db = seeded((row) => ({ ...row, input: row.input.replaceAll("\n", "\r\n") }));
  db.exec(sql);
  assert.ok(statements(db).every((text) => !text.includes(PLACEHOLDER)));
});

for (const [name, change] of Object.entries({
  "edited statement": (row) => ({ ...row, statement: `改寫過的題敘\n\n${PLACEHOLDER}` }),
  "changed sample": (row) => ({ ...row, input: "999\n" }),
  "ambiguous placeholder": (row) => ({ ...row, statement: row.statement + PLACEHOLDER }),
})) {
  test(`${name} is left alone`, () => {
    const db = seeded(change);
    const before = statements(db);
    db.exec(sql);
    assert.deepEqual(statements(db), before);
  });
}
