import type { Metadata, Viewport } from "next";
import "./globals.css";
import Nav from "@/components/Nav";
import BackgroundArt, { PageCover } from "@/components/BackgroundArt";
import TopBar from "@/components/TopBar";
import { getSessionUser } from "@/lib/supabase/server";

export const metadata: Metadata = {
  title: "CRICSTAR 11",
  description: "Season-long fantasy cricket with your friends.",
  applicationName: "CRICSTAR 11",
  appleWebApp: { capable: true, title: "CRICSTAR 11", statusBarStyle: "black-translucent" },
  icons: {
    icon: [{ url: "/icons/favicon-64.png", sizes: "64x64", type: "image/png" }, { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/apple-touch-icon.png", sizes: "180x180" }],
  },
  formatDetection: { telephone: false },
};
export const viewport: Viewport = {
  themeColor: "#040916", width: "device-width", initialScale: 1, viewportFit: "cover",
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { profile } = await getSessionUser();
  return (
    <html lang="en">
      <body className="antialiased">
        <BackgroundArt />
        {profile && <Nav isAdmin={!!profile.is_admin} />}
        <main className={profile ? "pb-24 md:pb-10 md:pl-60" : ""}>
          <TopBar />
          <PageCover />
          <div className="relative">{children}</div>
        </main>
      </body>
    </html>
  );
}
