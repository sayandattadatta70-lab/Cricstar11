import type { Power } from "@/lib/powers";
import { POWER_LABEL } from "@/lib/powers";

// Booster icons: our Gemini-made set (metallic emblems on glass tiles), one image per booster.
export const BOOSTER_COLOR: Record<Power, string> = {
  double_power: "#fdc237", triple_captain: "#f5d061", foreign_2x: "#2de2ff", indian_2x: "#ff9933",
  wk_2x: "#4ade80", batter_2x: "#fb923c", ar_2x: "#818cf8", bowler_2x: "#f87171",
  wild_card: "#f472b6", free_hit: "#2dd4bf", twelfth_man: "#c084fc",
};

/** A booster icon. `tile` = card size (44px, or `size`); otherwise it sits inline with text. */
export default function BoosterIcon({ power, className = "", tile = false, size }: {
  power: Power; className?: string; tile?: boolean; size?: number;
}) {
  const px = size ?? (tile ? 44 : undefined);
  const color = BOOSTER_COLOR[power];
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={`/boosters/${power}.webp`} alt={tile ? POWER_LABEL[power] : ""} aria-hidden={!tile} draggable={false}
      className={`inline-block shrink-0 rounded-[22%] align-middle ${className}`}
      style={{
        width: px ?? "1.35em", height: px ?? "1.35em",
        boxShadow: tile ? `0 8px 22px -10px ${color}cc` : undefined,
      }} />
  );
}
