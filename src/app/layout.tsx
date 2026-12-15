import type { Metadata, Viewport } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import BackgroundArt from "@/components/BackgroundArt";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "CRICSTAR 11",
  description: "Fantasy cricket with your private league.",
};
export const viewport: Viewport = { themeColor: "#080D18", width: "device-width", initialScale: 1 };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getSessionUser();
  return (
    <html lang="en">
      <body className="antialiased">
        <BackgroundArt />
        {profile && <Nav isAdmin={!!profile.is_admin} />}
        <main className={profile ? "pb-24 md:pb-10 md:pl-60" : ""}>{children}</main>
      </body>
    </html>
  );
}
