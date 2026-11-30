import { createHash } from "node:crypto";
import { z } from "zod";
import type { Session } from "@/lib/auth";
import { problemBaseFields } from "@/lib/problemSchema";

// 驗題者：能看隱藏測資、申請修改測資、處理題目回報；沒有管理後台權限。
export function isVerifier(session: Session | null | undefined) {
  return session?.role === "VERIFIER";
}
export function canVerify(session: Session | null | undefined) {
  return session?.role === "VERIFIER" || session?.role === "ADMIN";
}

const MAX_CASE_CHARS = 1_000_000;
export const proposedCaseSchema = z.object({
  input: z.string().max(MAX_CASE_CHARS, "單筆輸入過大"),
  output: z.string().max(MAX_CASE_CHARS, "單筆輸出過大"),
  isSample: z.boolean(),
  subtaskIndex: z.number().int().min(0).nullable().default(null),
});
export type ProposedCase = z.infer<typeof proposedCaseSchema>;

// 驗題者可直接修改的題目欄位；標籤、題型、公開狀態、PDF 仍只有管理員能改。
export const problemFieldsSchema = z.object(problemBaseFields);
export type ProblemFields = z.infer<typeof problemFieldsSchema>;

export function fieldsSignature(f: ProblemFields) {
  return createHash("sha256")
    .update(JSON.stringify([f.title, f.statement, f.difficulty, f.timeLimitMs, f.memoryLimitMb]))
    .digest("hex");
}

export const changeRequestSchema = z
  .object({
    fields: problemFieldsSchema.optional(),
    note: z.string().trim().min(1, "請說明修改原因").max(3000, "說明最多 3000 字"),
    testCases: z.array(proposedCaseSchema).min(1, "至少要有一筆測資").max(500, "測資最多 500 筆"),
  })
  .strict();

export const reportVerifySchema = z
  .object({
    // claim 認領；submit 送交核准；update 修改已填的處理說明；withdraw 撤回送審回到處理中
    action: z.enum(["claim", "submit", "update", "withdraw"]),
    note: z.string().trim().max(3000, "說明最多 3000 字").default(""),
    expectedUpdatedAt: z.iso.datetime(),
  })
  .strict()
  .refine((v) => v.action === "claim" || v.action === "withdraw" || v.note.length > 0, {
    message: "請填寫處理說明",
    path: ["note"],
  });

export const reviewRequestSchema = z
  .object({
    action: z.enum(["approve", "reject"]),
    adminNote: z.string().trim().max(3000, "備註最多 3000 字").default(""),
  })
  .strict();

// 測資內容的雜湊：核准時用來確認題目測資在申請後沒被別人改過。
export function testCaseSignature(
  cases: { input: string; output: string; isSample: boolean; subtaskId?: number | null }[],
) {
  const h = createHash("sha256");
  for (const c of cases) {
    h.update(JSON.stringify([c.input, c.output, c.isSample, c.subtaskId ?? null]));
    h.update("\n");
  }
  return h.digest("hex");
}

// 檢查子題對應：題目有子題時每筆都要指定，沒有子題則不可指定。
export function validateSubtaskIndexes(cases: ProposedCase[], subtaskCount: number): string | null {
  for (let i = 0; i < cases.length; i++) {
    const idx = cases[i].subtaskIndex;
    if (subtaskCount === 0 && idx != null) return `第 ${i + 1} 筆：這題沒有子題`;
    if (subtaskCount > 0 && (idx == null || idx >= subtaskCount)) return `第 ${i + 1} 筆：請指定有效的子題`;
  }
  return null;
}
