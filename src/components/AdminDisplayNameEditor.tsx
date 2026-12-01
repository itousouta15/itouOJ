"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export default function AdminDisplayNameEditor({
  userId,
  username,
  displayName,
}: {
  userId: string;
  username: string;
  displayName: string | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users/${userId}/display-name`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ displayName: draft.trim() }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => null);
        setError(data?.error ?? "儲存失敗，請稍後再試");
        return;
      }
      setEditing(false);
      router.refresh();
    } catch {
      setError("儲存失敗，請稍後再試");
    } finally {
      setBusy(false);
    }
  }

  if (!editing) {
    return (
      <button type="button" className="btn-secondary" onClick={() => {
        setDraft(displayName ?? "");
        setError("");
        setEditing(true);
      }}>
        修改顯示名稱
      </button>
    );
  }

  return (
    <form onSubmit={save} className="w-48 space-y-2">
      <label className="block text-xs text-dim">
        @{username} 的顯示名稱
        <input
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          placeholder="留空則顯示帳號"
          maxLength={30}
          disabled={busy}
          className="input mt-1 w-full"
        />
      </label>
      <div className="flex gap-2">
        <button type="submit" className="btn-primary" disabled={busy}>
          {busy ? "儲存中…" : "儲存"}
        </button>
        <button type="button" className="btn-secondary" disabled={busy} onClick={() => setEditing(false)}>
          取消
        </button>
      </div>
      {error && <p role="alert" className="text-xs text-[#ff6b6b]">{error}</p>}
    </form>
  );
}
