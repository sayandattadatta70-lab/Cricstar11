"use client";
import { useState } from "react";

export default function InviteBox({ code, name }: { code: string; name: string }) {
  const [done, setDone] = useState<string | null>(null);
  const link = typeof window === "undefined" ? `/join/${code}` : `${window.location.origin}/join/${code}`;
  const text = `Join my CRICSTAR 11 league "${name}" for IPL 2027: ${link} (code ${code})`;

  async function share() {
    if (navigator.share) {
      try { await navigator.share({ title: "CRICSTAR 11", text }); return; } catch { /* closed */ }
    }
    await navigator.clipboard.writeText(text);
    setDone("Invite copied");
  }
  return (
    <div className="card flex flex-wrap items-center justify-between gap-4 p-5">
      <div>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyan">Invite code</p>
        <p className="num mt-1 text-3xl tracking-[0.3em] text-gold">{code}</p>
      </div>
      <div className="flex gap-2">
        <a className="btn btn-ghost" href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noopener noreferrer">WhatsApp</a>
        <button className="btn btn-gold" onClick={share}>{done ?? "Share invite"}</button>
      </div>
    </div>
  );
}
