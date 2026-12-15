// Shared look for tournament cards (Home and the Tournaments page).
export interface Tournament { id: string; name: string; format: string; season: string; status: string; starts_on: string | null; ends_on: string | null }
export const T_STATUS: Record<string, string> = { coming_soon: "Coming soon", upcoming: "Open", active: "Live", completed: "Completed" };
export const T_ART: Record<string, string> = { "ipl-2027": "celebration", "icc-odi-wc": "trophy-gold", "icc-t20-wc": "fireworks", "icc-ct": "ball", bbl: "crowd-lights" };
export const T_LINE: Record<string, string> = {
  "ipl-2027": "Ten franchises. One XI for the whole season.",
  "icc-odi-wc": "Fifty overs a side and the biggest prize in the game.",
  "icc-t20-wc": "The world's best, twenty overs at a time.",
  "icc-ct": "Short, sharp, every match a knockout feel.",
  bbl: "Summer nights, big hits, Australian T20.",
};
export const T_TINT: Record<string, string> = {
  "ipl-2027": "from-[#F5C542]/30 via-[#040916]/30",
  "icc-odi-wc": "from-[#38BDF8]/30 via-[#040916]/40",
  "icc-t20-wc": "from-[#a855f7]/30 via-[#040916]/40",
  "icc-ct": "from-[#22C55E]/25 via-[#040916]/40",
  bbl: "from-[#f97316]/25 via-[#040916]/40",
};
export const isPlayable = (t: Pick<Tournament, "status">) => t.status !== "coming_soon";
