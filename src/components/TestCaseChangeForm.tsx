"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

type Case = { input: string; output: string; isSample: boolean; subtaskIndex: number | null };

export default function TestCaseChangeForm({
  problemId,
  initial,
  subtaskCount,
}: {
  problemId: number;
  initial: Case[];
  subtaskCount: number;
}) {
  const router = useRouter();
  const [cases, setCases] = useState<Case[]>(initial);
  const [note, setNote] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const update = (i: number, patch: Partial<Case>) =>
    setCases((list) => list.map((c, idx) => (idx === i ? { ...c, ...patch } : c)));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      const res = await fetch(`/api/verify/problems/${problemId}/change-requests`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ note, testCases: cases }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "送出失敗");
        return;
      }
      router.push(`/verify/requests/${data.id}`);
    } catch {
      setError("送出失敗，請檢查連線後再試");
    } finally {
      setSaving(false);
    }
  }

  return (
    <form onSubmit={submit} className="card space-y-4 p-4 sm:p-6">
      <h2 className="section-title">申請修改測資</h2>
      <p className="text-xs text-mute">
        在下方編輯整份測資後送出，管理員核准後才會整批取代現有測資。送出前請確認每筆輸入輸出都正確。
      </p>
      <fieldset disabled={saving} className="space-y-4">
        {cases.map((c, i) => (
          <div key={i} className="space-y-2 rounded border border-bd p-3">
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <span className="mono text-mute">#{i + 1}</span>
              <label className="flex items-center gap-1">
                <input type="checkbox" checked={c.isSample} onChange={(e) => update(i, { isSample: e.target.checked })} />
                範例（顯示在題目頁）
              </label>
              {subtaskCount > 0 && (
                <label className="flex items-center gap-1">
                  子題
                  <select
                    className="input"
                    value={c.subtaskIndex ?? ""}
                    onChange={(e) => update(i, { subtaskIndex: e.target.value === "" ? null : Number(e.target.value) })}
                  >
                    <option value="">未指定</option>
                    {Array.from({ length: subtaskCount }, (_, k) => (
                      <option key={k} value={k}>子題 {k + 1}</option>
                    ))}
                  </select>
                </label>
              )}
              <button type="button" className="btn-danger ml-auto" onClick={() => setCases((l) => l.filter((_, k) => k !== i))}>
                刪除
              </button>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              <textarea className="input mono min-h-24 text-xs" value={c.input} onChange={(e) => update(i, { input: e.target.value })} aria-label={`第 ${i + 1} 筆輸入`} />
              <textarea className="input mono min-h-24 text-xs" value={c.output} onChange={(e) => update(i, { output: e.target.value })} aria-label={`第 ${i + 1} 筆輸出`} />
            </div>
          </div>
        ))}
        <button
          type="button"
          className="btn-secondary"
          onClick={() => setCases((l) => [...l, { input: "", output: "", isSample: false, subtaskIndex: subtaskCount > 0 ? 0 : null }])}
        >
          ＋ 新增測資
        </button>
        <label className="block text-sm">
          修改原因
          <textarea className="input mt-2 min-h-24 w-full" value={note} onChange={(e) => setNote(e.target.value)} maxLength={3000} required />
        </label>
      </fieldset>
      {error && <p role="alert" className="text-sm text-[#ff6b6b]">{error}</p>}
      <button className="btn-primary" type="submit" disabled={saving}>{saving ? "送出中…" : "送出申請"}</button>
    </form>
  );
}
