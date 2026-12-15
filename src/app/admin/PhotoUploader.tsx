"use client";
import { useRouter } from "next/navigation";
import { useMemo, useState } from "react";
import PlayerAvatar from "@/components/PlayerAvatar";
import { createClient } from "@/lib/supabase/client";

export interface AdminPlayer { id: string; name: string; code: string; color: string | null; photo: string | null; verified: boolean }

// Admin uploads a photo they have the right to use; it replaces the Wikimedia one.
export default function PhotoUploader({ players }: { players: AdminPlayer[] }) {
  const router = useRouter();
  const [show, setShow] = useState<"missing" | "review" | "all">("missing");
  const [q, setQ] = useState("");
  const [picked, setPicked] = useState<AdminPlayer | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [credit, setCredit] = useState("");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const list = useMemo(() => players.filter((p) =>
    (show === "all" || (show === "missing" ? !p.photo : p.photo && !p.verified)) &&
    p.name.toLowerCase().includes(q.toLowerCase())), [players, show, q]);
  const counts = { missing: players.filter((p) => !p.photo).length, review: players.filter((p) => p.photo && !p.verified).length };

  async function upload() {
    if (!picked || !file) return;
    if (file.size > 2 * 1024 * 1024) return setMsg("Keep the photo under 2 MB.");
    setBusy(true); setMsg(null);
    const sb = createClient();
    const ext = file.type === "image/png" ? "png" : file.type === "image/webp" ? "webp" : "jpg";
    const path = `${picked.id}-${Date.now()}.${ext}`;
    const up = await sb.storage.from("player-photos").upload(path, file, { contentType: file.type, upsert: true });
    if (up.error) { setBusy(false); return setMsg(up.error.message); }
    const url = sb.storage.from("player-photos").getPublicUrl(path).data.publicUrl;
    const { error } = await sb.from("players").update({
      image_path: url, image_credit: credit.trim() || "Uploaded by admin", image_license: "Used with permission",
      image_source_url: null, image_original_url: null, image_verified: true,
    }).eq("id", picked.id);
    setBusy(false);
    if (error) return setMsg(error.message);
    setMsg(`Saved photo for ${picked.name}.`); setPicked(null); setFile(null); setCredit("");
    router.refresh();
  }

  async function approve(p: AdminPlayer) {
    const { error } = await createClient().from("players").update({ image_verified: true }).eq("id", p.id);
    if (error) setMsg(error.message); else router.refresh();
  }

  return (
    <section className="card mt-10 p-5">
      <h2 className="font-display text-xl font-bold">Player photos</h2>
      <p className="mt-1 text-sm text-ink-2">
        Upload only photos you have permission to use: your own, the player&apos;s, or a free licence. No screenshots from IPL, ESPN or Google Images.
      </p>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        <button className="chip" data-on={show === "missing"} onClick={() => setShow("missing")}>No photo · {counts.missing}</button>
        <button className="chip" data-on={show === "review"} onClick={() => setShow("review")}>Check these · {counts.review}</button>
        <button className="chip" data-on={show === "all"} onClick={() => setShow("all")}>All · {players.length}</button>
        <input className="input ml-auto max-w-52 py-1.5 text-sm" placeholder="Search player" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <ul className="mt-3 grid max-h-80 gap-1 overflow-y-auto sm:grid-cols-2">
        {list.map((p) => (
          <li key={p.id}>
            <div className={`flex items-center gap-3 rounded-xl px-2 py-1.5 ${picked?.id === p.id ? "bg-white/[.08] glow-cyan" : "hover:bg-white/[.04]"}`}>
              <button className="flex flex-1 items-center gap-3 text-left" onClick={() => { setPicked(p); setMsg(null); }}>
                <PlayerAvatar name={p.name} color={p.color} photo={p.photo} size={36} />
                <span className="flex-1 truncate text-sm">{p.name} <span className="text-xs text-ink-2">{p.code}</span></span>
              </button>
              {p.photo && !p.verified && <button className="btn btn-cyan px-2.5 py-1 text-xs" onClick={() => approve(p)}>Looks right</button>}
            </div>
          </li>
        ))}
        {!list.length && <li className="text-sm text-ink-2">Nothing here.</li>}
      </ul>
      {picked && (
        <div className="mt-4 grid gap-3 rounded-2xl border border-line p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end">
          <label className="flex flex-col gap-1 text-sm">New photo for {picked.name}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="input py-1.5 text-sm"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)} />
          </label>
          <label className="flex flex-col gap-1 text-sm">Credit (photographer or source)
            <input className="input text-sm" value={credit} onChange={(e) => setCredit(e.target.value)} placeholder="e.g. photographer name" />
          </label>
          <button className="btn btn-gold" disabled={!file || busy} onClick={upload}>{busy ? "Uploading…" : "Upload"}</button>
        </div>
      )}
      {msg && <p className="mt-3 text-sm text-cyan" role="status">{msg}</p>}
    </section>
  );
}
