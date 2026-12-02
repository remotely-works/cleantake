"use client";
import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";

function ActivateForm() {
  const params = useSearchParams();
  const [code, setCode] = useState(params.get("code") || "");
  const [status, setStatus] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setStatus(null);
    try {
      const res = await fetch("/v1/auth/activate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ user_code: code }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Activation failed");
      setStatus(`Approved ${data.user_code}. You can return to your terminal.`);
    } catch (err) {
      setStatus(err instanceof Error ? err.message : "Activation failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: 32 }}>
      <form onSubmit={submit} style={{ maxWidth: 440, width: "100%", background: "#fff", borderRadius: 20, border: "1px solid rgba(25,25,24,0.1)", padding: 32, display: "flex", flexDirection: "column", gap: 16 }}>
        <h1 style={{ margin: 0, fontSize: 24, letterSpacing: "-0.02em" }}>Approve CleanTake CLI</h1>
        <p style={{ margin: 0, fontSize: 14, color: "#656461" }}>Enter the code displayed in your terminal to link CleanTake CLI to your organization.</p>
        <input
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase())}
          placeholder="ABCD-1234"
          required
          style={{ padding: "12px 14px", borderRadius: 12, border: "1px solid rgba(25,25,24,0.18)", fontSize: 18, fontFamily: "ui-monospace, Menlo, monospace", letterSpacing: "0.08em", textAlign: "center" }}
        />
        <button type="submit" disabled={busy} style={{ padding: "11px 18px", borderRadius: 999, border: 0, background: "#191918", color: "#fff", fontSize: 14, fontWeight: 500, cursor: "pointer" }}>
          {busy ? "Approving…" : "Approve device"}
        </button>
        {status && <p style={{ margin: 0, fontSize: 13.5, color: "#0f7b6c" }}>{status}</p>}
      </form>
    </main>
  );
}

export default function ActivatePage() {
  return <Suspense fallback={null}><ActivateForm /></Suspense>;
}
