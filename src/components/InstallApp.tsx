"use client";
import { useEffect, useState } from "react";

interface InstallPrompt extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> }

// Registers the service worker and offers "Install app" where the browser supports it.
// iPhone Safari has no install button, so it shows the Share → Add to Home Screen steps instead.
export default function InstallApp({ compact = false }: { compact?: boolean }) {
  const [prompt, setPrompt] = useState<InstallPrompt | null>(null);
  const [installed, setInstalled] = useState(false);
  const [ios, setIos] = useState(false);
  const [showIos, setShowIos] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) navigator.serviceWorker.register("/sw.js").catch(() => {});
    const standalone = window.matchMedia("(display-mode: standalone)").matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true;
    setInstalled(standalone);
    setIos(/iphone|ipad|ipod/i.test(navigator.userAgent));
    const onPrompt = (e: Event) => { e.preventDefault(); setPrompt(e as InstallPrompt); };
    const onInstalled = () => { setInstalled(true); setPrompt(null); };
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => { window.removeEventListener("beforeinstallprompt", onPrompt); window.removeEventListener("appinstalled", onInstalled); };
  }, []);

  if (installed || (!prompt && !ios)) return null;

  return (
    <div className={compact ? "" : "card mt-6 flex flex-wrap items-center justify-between gap-3 p-4"}>
      {!compact && (
        <div className="flex items-center gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icons/icon-192.png" alt="" className="h-11 w-11 rounded-xl" />
          <div>
            <p className="font-semibold">Get the CRICSTAR 11 app</p>
            <p className="text-xs text-ink-2">Install it on your home screen. Opens full-screen, no app store needed.</p>
          </div>
        </div>
      )}
      {prompt ? (
        <button className="btn btn-gold text-sm" onClick={async () => { await prompt.prompt(); await prompt.userChoice; setPrompt(null); }}>
          Install app
        </button>
      ) : (
        <button className="btn btn-gold text-sm" onClick={() => setShowIos((v) => !v)}>How to install</button>
      )}
      {showIos && (
        <ol className="w-full list-decimal space-y-1 pl-5 text-sm text-ink-2">
          <li>Open this page in <b className="text-ink">Safari</b>.</li>
          <li>Tap the <b className="text-ink">Share</b> button (the square with an arrow).</li>
          <li>Choose <b className="text-ink">Add to Home Screen</b>, then <b className="text-ink">Add</b>.</li>
        </ol>
      )}
    </div>
  );
}
