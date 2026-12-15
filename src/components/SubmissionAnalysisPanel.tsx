"use client";

import { useEffect, useState } from "react";

type Stored = { content: string; model: string; status: "DRAFT" | "PUBLISHED"; publishedAt: string | null };
type ModelOption = { value: string; label: string };
type Loaded = { analysis: Stored | null; models: ModelOption[]; errors: string[]; defaultModel: string };

async function call(id: number, method: string, body?: unknown) {
  const res = await fetch(`/api/submissions/${id}/analysis`, {
    method,
    headers: { "Content-Type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = (await res.json().catch(() => ({}))) as { analysis?: Stored | null; error?: string };
  if (!res.ok) throw new Error(data.error ?? `操作失敗 (${res.status})`);
  return data.analysis ?? null;
}

// 管理員專用：按「分析」才會呼叫 AI；結果是草稿，驗證發布後提交者才看得到。
export default function SubmissionAnalysisPanel({ id }: { id: number }) {
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [stored, setStored] = useState<Stored | null>(null);
  const [text, setText] = useState("");
  const [model, setModel] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const res = await fetch(`/api/submissions/${id}/analysis`, { cache: "no-store" });
        const data = (await res.json()) as Loaded & { error?: string };
        if (!res.ok) throw new Error(data.error ?? `讀取失敗 (${res.status})`);
        if (!alive) return;
        setLoaded(data); setStored(data.analysis); setText(data.analysis?.content ?? ""); setModel(data.defaultModel);
      } catch (e) {
        if (alive) setError(e instanceof Error ? e.message : "讀取失敗");
      }
    })();
    return () => { alive = false; };
  }, [id]);

  const dirty = text.trim() !== (stored?.content ?? "").trim();
  const published = stored?.status === "PUBLISHED" && !dirty;
  const usedModel = stored?.model ?? "manual";

  async function run(job: () => Promise<void>) {
    setBusy(true); setError("");
    try { await job(); } catch (e) { setError(e instanceof Error ? e.message : "操作失敗"); } finally { setBusy(false); }
  }
  const generate = () => run(async () => {
    if ((stored || dirty) && !confirm("重新分析會覆蓋目前的內容（已發布的也會退回草稿）。要繼續嗎？")) return;
    const next = await call(id, "POST", { model });
    setStored(next); setText(next?.content ?? "");
  });
  const save = () => run(async () => { const next = await call(id, "PUT", { content: text, model: usedModel }); setStored(next); });
  const publish = () => run(async () => {
    if (!confirm("確定已檢查過內容？發布後這份提交的提交者就看得到這份分析。")) return;
    if (dirty || !stored) await call(id, "PUT", { content: text, model: usedModel });
    setStored(await call(id, "PATCH", { action: "publish" }));
  });
  const unpublish = () => run(async () => { setStored(await call(id, "PATCH", { action: "unpublish" })); });
  const remove = () => run(async () => {
    if (!confirm("確定刪除這份分析？")) return;
    await call(id, "DELETE"); setStored(null); setText("");
  });

  return (
    <div className="space-y-3 rounded-lg border border-bd p-4">
      <h2 className="section-title">AI 分析（管理員）</h2>
      <div className="flex flex-wrap items-center gap-3">
        <select className="input w-auto max-w-xs" value={model} onChange={(e) => setModel(e.target.value)} aria-label="模型" disabled={!loaded?.models.length || busy}>
          {(loaded?.models ?? []).map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
        </select>
        <button type="button" className="btn-primary" onClick={generate} disabled={busy || !loaded?.models.length}>
          {busy ? "處理中…" : "分析"}
        </button>
        <span className="text-sm text-mute">按下才會把題目、程式碼與評測結果送到 AI 服務（每人每小時 20 次）。</span>
      </div>
      {loaded?.errors.map((e) => <p key={e} className="text-sm text-red-400" role="alert">{e}</p>)}
      {error && <p className="text-sm text-red-400" role="alert">{error}</p>}
      {(text || stored) && (
        <>
          <p className="text-sm">
            狀態：
            {published ? <strong>已發布（提交者看得到）</strong>
              : stored?.status === "PUBLISHED" ? <strong>已修改，尚未重新發布（提交者看到的仍是舊版）</strong>
              : stored ? "草稿（只有管理員看得到）" : "尚未儲存"}
            {stored && <span className="text-mute">　模型：{stored.model}</span>}
          </p>
          <textarea className="input h-80 w-full font-mono text-[13px]" value={text} onChange={(e) => setText(e.target.value)} aria-label="分析內容（Markdown）" />
          <div className="flex flex-wrap gap-2">
            <button type="button" className="btn-secondary" onClick={save} disabled={busy || !text.trim() || !dirty}>儲存草稿</button>
            <button type="button" className="btn-primary" onClick={publish} disabled={busy || !text.trim() || published}>驗證並發布</button>
            {stored?.status === "PUBLISHED" && <button type="button" className="btn-secondary" onClick={unpublish} disabled={busy}>撤回發布</button>}
            {stored && <button type="button" className="btn-secondary" onClick={remove} disabled={busy}>刪除</button>}
          </div>
        </>
      )}
    </div>
  );
}
