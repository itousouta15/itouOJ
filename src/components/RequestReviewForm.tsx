"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export default function RequestReviewForm({ id }: { id: number }) {
  const router = useRouter();
  const [adminNote, setAdminNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function review(action: "approve" | "reject") {
    if (action === "approve" && !confirm("核准後會整批取代這題的測資，確定嗎？")) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/testcase-requests/${id}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, adminNote }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(data.error ?? "處理失敗");
        return;
      }
      router.refresh();
    } catch {
      setError("處理失敗，請檢查連線後再試");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="card space-y-3 p-4 sm:p-6">
      <h2 className="section-title">管理員核准</h2>
      <textarea
        className="input min-h-20 w-full"
        placeholder="備註（選填，駁回時建議說明原因）"
        value={adminNote}
        onChange={(e) => setAdminNote(e.target.value)}
        maxLength={3000}
        disabled={busy}
      />
      {error && <p role="alert" className="text-sm text-[#ff6b6b]">{error}</p>}
      <div className="flex gap-3">
        <button className="btn-primary" disabled={busy} onClick={() => review("approve")}>核准並套用</button>
        <button className="btn-danger" disabled={busy} onClick={() => review("reject")}>駁回</button>
      </div>
    </section>
  );
}
