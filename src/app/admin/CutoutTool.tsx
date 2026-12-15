"use client";
// Cuts each licensed player photo down to head-and-shoulders on a transparent
// background, in the admin's browser, and saves it to the player-photos bucket.
// The free licences allow edits; the card keeps the credit and says it was edited.
import { useRouter } from "next/navigation";
import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface CutoutPlayer { id: string; name: string; original: string; license: string | null; done: boolean }

const VERSION = "1.4.0";
const WASM = `https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@${VERSION}/wasm`;
const MODEL = "https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite";
const OUT_W = 480, OUT_H = 600;

function loadImage(src: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.referrerPolicy = "no-referrer";
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error("could not load image"));
    img.src = src;
  });
}

function bbox(mask: Float32Array, w: number, h: number, t = 0.5) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    if (mask[y * w + x] > t) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  }
  return x1 < 0 ? null : { x0, y0, x1, y1 };
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function cutout(seg: any, img: HTMLImageElement): Promise<Blob> {
  const w = img.naturalWidth, h = img.naturalHeight;
  const res = seg.segment(img);
  const masks = res.confidenceMasks as { getAsFloat32Array(): Float32Array; width: number; height: number; close(): void }[];
  const mw = masks[0].width, mh = masks[0].height;
  const bg = masks[0].getAsFloat32Array();
  const face = masks[3].getAsFloat32Array();
  const hair = masks[1].getAsFloat32Array();
  masks.forEach((m) => m.close());
  res.close?.();

  // Person alpha at mask resolution, scaled up onto a canvas the size of the photo.
  const a = document.createElement("canvas"); a.width = mw; a.height = mh;
  const actx = a.getContext("2d")!;
  const ad = actx.createImageData(mw, mh);
  for (let i = 0; i < mw * mh; i++) {
    const v = Math.max(0, Math.min(1, (1 - bg[i] - 0.15) / 0.7)); // soften the edge
    ad.data[i * 4 + 3] = Math.round(v * 255);
  }
  actx.putImageData(ad, 0, 0);

  const full = document.createElement("canvas"); full.width = w; full.height = h;
  const f = full.getContext("2d")!;
  f.drawImage(img, 0, 0);
  f.globalCompositeOperation = "destination-in";
  f.imageSmoothingQuality = "high";
  f.drawImage(a, 0, 0, w, h);

  // Frame on the face (face skin + hair): head near the top, shoulders at the bottom.
  const head = new Float32Array(mw * mh);
  for (let i = 0; i < head.length; i++) head[i] = Math.max(face[i], hair[i]);
  const fb = bbox(face, mw, mh) ?? bbox(head, mw, mh);
  if (!fb) throw new Error("no face found");
  const hb = bbox(head, mw, mh) ?? fb;
  const sx = w / mw, sy = h / mh;
  const faceH = (fb.y1 - fb.y0) * sy;
  const cx = ((fb.x0 + fb.x1) / 2) * sx;
  const top = hb.y0 * sy - faceH * 0.35;
  let cropH = faceH * 3.1;
  let cropW = cropH * (OUT_W / OUT_H);
  if (cropW > w) { cropW = w; cropH = cropW * (OUT_H / OUT_W); }
  const x = Math.max(0, Math.min(w - cropW, cx - cropW / 2));
  const y = Math.max(0, top);

  const out = document.createElement("canvas"); out.width = OUT_W; out.height = OUT_H;
  const o = out.getContext("2d")!;
  o.imageSmoothingQuality = "high";
  o.drawImage(full, x, y, cropW, cropH, 0, 0, OUT_W, OUT_W * (cropH / cropW));
  return new Promise((resolve, reject) => out.toBlob((b) => (b ? resolve(b) : reject(new Error("encode failed"))), "image/png"));
}

export default function CutoutTool({ players }: { players: CutoutPlayer[] }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [log, setLog] = useState<string[]>([]);
  const todo = players.filter((p) => !p.done);

  async function run(list: CutoutPlayer[]) {
    setBusy(true); setLog([]);
    const say = (s: string) => setLog((l) => [...l, s]);
    try {
      say("Loading the cut-out model…");
      const { FilesetResolver, ImageSegmenter } = await import("@mediapipe/tasks-vision");
      const vision = await FilesetResolver.forVisionTasks(WASM);
      const seg = await ImageSegmenter.createFromOptions(vision, {
        baseOptions: { modelAssetPath: MODEL, delegate: "CPU" },
        runningMode: "IMAGE", outputConfidenceMasks: true, outputCategoryMask: false,
      });
      const sb = createClient();
      let ok = 0;
      for (const p of list) {
        try {
          const blob = await cutout(seg, await loadImage(p.original));
          const path = `cutouts/${p.id}.png`;
          const up = await sb.storage.from("player-photos").upload(path, blob, { contentType: "image/png", upsert: true });
          if (up.error) throw up.error;
          const url = `${sb.storage.from("player-photos").getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
          const lic = (p.license ?? "").replace(/ · background removed$/, "");
          const { error } = await sb.from("players").update({
            image_path: url, image_license: `${lic} · background removed`,
          }).eq("id", p.id);
          if (error) throw error;
          ok++; say(`✓ ${p.name}`);
        } catch (e) {
          say(`✗ ${p.name}: ${e instanceof Error ? e.message : "failed"}`);
        }
      }
      seg.close();
      say(`Done: ${ok} of ${list.length} cut out.`);
      router.refresh();
    } catch (e) {
      say(`Couldn't start: ${e instanceof Error ? e.message : String(e)}`);
    }
    setBusy(false);
  }

  return (
    <section className="card mt-6 p-5">
      <h2 className="font-display text-xl font-bold">Cut-out faces</h2>
      <p className="mt-1 text-sm text-ink-2">
        Removes the background from each Wikimedia photo and frames the head and shoulders, so every card sits on its team colours.
        Runs in this browser. {players.length - todo.length} of {players.length} done.
      </p>
      <div className="mt-4 flex flex-wrap gap-2">
        <button className="btn btn-gold" disabled={busy || !todo.length} onClick={() => run(todo)}>
          {busy ? "Working…" : `Cut out ${todo.length} photo${todo.length === 1 ? "" : "s"}`}
        </button>
        <button className="btn btn-ghost" disabled={busy || !players.length} onClick={() => run(players)}>Redo all</button>
      </div>
      {log.length > 0 && (
        <pre className="mt-4 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl bg-black/30 p-3 text-xs text-ink-2" role="log">{log.join("\n")}</pre>
      )}
    </section>
  );
}
