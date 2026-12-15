import type { MetadataRoute } from "next";

// Lets phones install CRICSTAR 11 to the home screen as a full-screen app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "CRICSTAR 11",
    short_name: "CRICSTAR 11",
    description: "Season-long fantasy cricket with your friends.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    orientation: "portrait",
    background_color: "#040916",
    theme_color: "#040916",
    categories: ["sports", "games"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "My Team", url: "/team", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
      { name: "Leagues", url: "/leagues", icons: [{ src: "/icons/icon-192.png", sizes: "192x192" }] },
    ],
  };
}
