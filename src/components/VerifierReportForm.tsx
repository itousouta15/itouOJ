"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function VerifierReportForm({
  id,
  status,
  updatedAt,
}: {
  id: number;
  status: string;
  updatedAt: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(action: "claim" | "submit") {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/verify/reports/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, note, expectedUpdatedAt: updatedAt }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "更新失敗");
        return;
      }
      router.refresh();
    } catch {
      setError("更新失敗，請檢查連線後再試");
    } finally {
      setBusy(false);
    }
  }

  if (status === "PENDING_APPROVAL") {
    return <p className="card p-4 text-sm text-dim">你已送交處理結果，等待管理員核准。</p>;
  }
  if (status === "RESOLVED" || status === "CLOSED") return null;

  return (
    <section className="card space-y-3 p-4 sm:p-6">
      <h2 className="section-title">驗題者處理</h2>
      <p className="text-xs text-mute">
        可到「驗題」頁查看隱藏測資並申請修改。處理完成後填寫說明並送交管理員，由管理員最後核准結案。
      </p>
      <textarea
        className="input min-h-24 w-full"
        placeholder="處理說明（例如：已確認測資錯誤，已送出測資修改申請 #12）"
        value={note}
        onChange={(e) => setNote(e.target.value)}
        maxLength={3000}
        disabled={busy}
      />
      {error && <p role="alert" className="text-sm text-[#ff6b6b]">{error}</p>}
      <div className="flex gap-3">
        {status === "OPEN" && (
          <button className="btn-secondary" disabled={busy} onClick={() => send("claim")}>認領處理</button>
        )}
        <button className="btn-primary" disabled={busy || !note.trim()} onClick={() => send("submit")}>
          送交管理員核准
        </button>
      </div>
    </section>
  );
}
