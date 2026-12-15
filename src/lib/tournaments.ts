// Shared look for tournament cards (Home and the Tournaments page).
export interface Tournament { id: string; name: string; format: string; season: string; status: string; starts_on: string | null; ends_on: string | null }
export const T_STATUS: Record<string, string> = { coming_soon: "Coming soon", upcoming: "Open", active: "Live", completed: "Completed" };
export const T_ART: Record<string, string> = { "ipl-2027": "stadium", "icc-odi-wc": "trophy", "icc-t20-wc": "fireworks", "icc-ct": "aerial" };
export const T_TINT: Record<string, string> = {
  "ipl-2027": "from-[#F5C542]/30 via-[#040916]/30",
  "icc-odi-wc": "from-[#38BDF8]/30 via-[#040916]/40",
  "icc-t20-wc": "from-[#a855f7]/30 via-[#040916]/40",
  "icc-ct": "from-[#22C55E]/25 via-[#040916]/40",
};
export const isPlayable = (t: Pick<Tournament, "status">) => t.status !== "coming_soon";
