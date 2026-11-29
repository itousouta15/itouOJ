"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type Role = "USER" | "VERIFIER" | "ADMIN";

export default function AdminRoleToggle({
  userId,
  role,
}: {
  userId: string;
  role: string;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function setRole(next: Role) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}/role`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ role: next }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "變更失敗");
        return;
      }
      router.refresh();
    } catch {
      setError("變更失敗，請稍後再試");
    } finally {
      setBusy(false);
    }
  }

  const options: { to: Role; label: string; className: string }[] = [
    ...(role !== "USER" ? [{ to: "USER" as const, label: "降為一般使用者", className: role === "ADMIN" ? "btn-danger" : "btn-secondary" }] : []),
    ...(role !== "VERIFIER" ? [{ to: "VERIFIER" as const, label: "設為驗題者", className: "btn-secondary" }] : []),
    ...(role !== "ADMIN" ? [{ to: "ADMIN" as const, label: "設為管理員", className: "btn-secondary" }] : []),
  ];

  return (
    <div className="flex flex-col items-end gap-1">
      {options.map((o) => (
        <button key={o.to} className={o.className} disabled={busy} onClick={() => setRole(o.to)}>
          {busy ? "處理中…" : o.label}
        </button>
      ))}
      {error && <p className="text-xs text-[#ff6b6b]">{error}</p>}
    </div>
  );
}
