import type { NextConfig } from "next";

const ART = "public, max-age=604800, stale-while-revalidate=2592000";

const nextConfig: NextConfig = {
  experimental: {
    // Revisiting a tab within 30 s (Home ↔ My Team ↔ Leagues) is instant, from the in-app cache.
    staleTimes: { dynamic: 30, static: 300 },
  },
  async headers() {
    return ["/bg/:p*", "/bg-lit/:p*", "/hero/:p*", "/boosters/:p*", "/icons/:p*"].map((source) => ({
      source, headers: [{ key: "Cache-Control", value: ART }],
    }));
  },
};

export default nextConfig;
