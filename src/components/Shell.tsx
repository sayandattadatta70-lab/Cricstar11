"use client";
import { usePathname } from "next/navigation";

// Leaves room for the side/bottom nav on app screens; the public landing pages are full-bleed.
export default function Shell({ signedIn, children }: { signedIn: boolean; children: React.ReactNode }) {
  const path = usePathname();
  const bare = path.startsWith("/login") || path.startsWith("/play/");
  return <main className={signedIn && !bare ? "pb-24 md:pb-10 md:pl-60" : ""}>{children}</main>;
}
