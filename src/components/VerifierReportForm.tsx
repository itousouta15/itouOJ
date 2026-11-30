"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function VerifierReportForm({
  id,
  status,
  updatedAt,
  verifierNote,
}: {
  id: number;
  status: string;
  updatedAt: string;
  verifierNote: string;
}) {
  const router = useRouter();
  const [note, setNote] = useState(verifierNote);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function send(action: "claim" | "submit" | "update" | "withdraw") {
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

  if (status === "RESOLVED" || status === "CLOSED") return null;

  return (
    <section className="card space-y-3 p-4 sm:p-6">
      <h2 className="section-title">驗題者處理</h2>
      <p className="text-xs text-mute">
        {status === "PENDING_APPROVAL"
          ? "已送交管理員，等待最後核准。核准前仍可修改說明或撤回送審。"
          : "可到「驗題」頁查看隱藏測資並修改題目。處理完成後填寫說明並送交管理員，由管理員最後核准結案。"}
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
      <div className="flex flex-wrap gap-3">
        {status === "OPEN" && (
          <button className="btn-secondary" disabled={busy} onClick={() => send("claim")}>認領處理</button>
        )}
        {status === "IN_PROGRESS" && (
          <button className="btn-secondary" disabled={busy || !note.trim()} onClick={() => send("update")}>儲存說明</button>
        )}
        {status === "PENDING_APPROVAL" ? (
          <>
            <button className="btn-primary" disabled={busy || !note.trim()} onClick={() => send("update")}>更新說明</button>
            <button className="btn-secondary" disabled={busy} onClick={() => send("withdraw")}>撤回送審</button>
          </>
        ) : (
          <button className="btn-primary" disabled={busy || !note.trim()} onClick={() => send("submit")}>
            送交管理員核准
          </button>
        )}
      </div>
    </section>
  );
}
