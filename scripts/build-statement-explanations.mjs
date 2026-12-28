// 把 scripts/fixtures/statement-explanations/<批次>.json 轉成 migration SQL。
// 只替換佔位句「見下方範例輸入與輸出。」，題敘其他部分原封不動。
// 用法：node scripts/build-statement-explanations.mjs <批次.json> <migration.sql>
import { readFile, writeFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";

export const PLACEHOLDER = "見下方範例輸入與輸出。";
const quote = (text) => `'${text.replaceAll("'", "''")}'`;

export function buildSql(items) {
  const head = `-- 為題敘補上逐筆範例說明，取代「${PLACEHOLDER}」。
-- 題號、題敘特徵、第一組範例都相符，且佔位句恰好出現一次才更新；
-- 管理員改過的題目、測資、評測紀錄都不受影響，重複執行也不會再變動。
`;
  return (
    head +
    items
      .map(
        (p) => `
UPDATE "Problem"
SET "statement" = replace("statement", ${quote(PLACEHOLDER)}, ${quote(p.explanation)})
WHERE "type" = 'PROGRAMMING'
  AND "problemCode" = ${quote(p.code)}
  AND instr("statement", ${quote(p.anchor)}) > 0
  AND length("statement") - length(replace("statement", ${quote(PLACEHOLDER)}, '')) = ${PLACEHOLDER.length}
  AND EXISTS (
    SELECT 1 FROM "TestCase"
    WHERE "TestCase"."problemId" = "Problem"."id"
      AND "TestCase"."isSample" = 1
      AND trim(replace("TestCase"."input", char(13), ''), char(10) || ' ') = ${quote(p.sampleInput)}
  );
`,
      )
      .join("")
  );
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [input, output] = process.argv.slice(2);
  await writeFile(output, buildSql(JSON.parse(await readFile(input, "utf8"))));
}
