import type { Power } from "@/lib/powers";

// Custom line icons for the boosters: one stroke weight, rounded ends, coloured per booster.
export const BOOSTER_COLOR: Record<Power, string> = {
  double_power: "#fdc237", triple_captain: "#f5d061", foreign_2x: "#2de2ff", indian_2x: "#ff9933",
  wk_2x: "#4ade80", batter_2x: "#fb923c", ar_2x: "#818cf8", bowler_2x: "#f87171",
  wild_card: "#f472b6", free_hit: "#2dd4bf", twelfth_man: "#c084fc",
};

function Glyph({ power }: { power: Power }) {
  switch (power) {
    case "double_power":
      return <path d="M13.2 2.8 5.6 13.4h5.6l-1 7.8 8.2-11h-5.6z" />;
    case "triple_captain":
      return (<>
        <path d="M4 8.2 7.8 12 12 5.6 16.2 12 20 8.2l-1.6 9.6H5.6z" />
        <path d="M5.8 20.6h12.4" />
        <circle cx="4" cy="7.4" r=".9" fill="currentColor" /><circle cx="12" cy="4.6" r=".9" fill="currentColor" /><circle cx="20" cy="7.4" r=".9" fill="currentColor" />
      </>);
    case "foreign_2x":
      return (<>
        <circle cx="12" cy="12" r="8.6" />
        <path d="M3.4 12h17.2M12 3.4c2.6 2.4 3.9 5.3 3.9 8.6s-1.3 6.2-3.9 8.6c-2.6-2.4-3.9-5.3-3.9-8.6S9.4 5.8 12 3.4z" />
      </>);
    case "indian_2x":
      return (<>
        <circle cx="12" cy="12" r="8.6" />
        <circle cx="12" cy="12" r="1.5" fill="currentColor" />
        {Array.from({ length: 12 }).map((_, i) => {
          const a = (i * Math.PI) / 6;
          return <path key={i} d={`M${(12 + Math.cos(a) * 2.6).toFixed(2)} ${(12 + Math.sin(a) * 2.6).toFixed(2)}L${(12 + Math.cos(a) * 7.6).toFixed(2)} ${(12 + Math.sin(a) * 7.6).toFixed(2)}`} strokeWidth="1" />;
        })}
      </>);
    case "wk_2x":
      return (<>
        <path d="M7.2 11.2V6.6a1.3 1.3 0 0 1 2.6 0V10M9.8 10V5.2a1.3 1.3 0 0 1 2.6 0V10M12.4 10V5.8a1.3 1.3 0 0 1 2.6 0v5" />
        <path d="M15 11.2V8.6a1.3 1.3 0 0 1 2.6 0v5c0 4-2.6 6.9-6.3 6.9-3.4 0-6.1-2.6-6.1-5.8v-2a1.3 1.3 0 0 1 2-1.1" />
      </>);
    case "batter_2x":
      return (<>
        <path d="M7.4 13.5 17.9 3a1.6 1.6 0 0 1 2.2 0l.9.9a1.6 1.6 0 0 1 0 2.2L10.5 16.6z" />
        <path d="M9 15 3.4 20.6M5 17.6l1.4 1.4" />
      </>);
    case "ar_2x":
      return (<>
        <path d="M5.6 12.2 14 3.8a1.4 1.4 0 0 1 2 0l.7.7a1.4 1.4 0 0 1 0 2L8.3 14.9z" />
        <path d="M7 13.6 3 17.6" />
        <circle cx="16.8" cy="16.8" r="3.6" />
        <path d="M14.4 14.4c1.2.6 2.2 1.6 2.8 2.8" strokeWidth="1" />
      </>);
    case "bowler_2x":
      return (<>
        <circle cx="12" cy="12" r="8.6" />
        <path d="M8.4 4.4c1.9 2.1 2.8 4.6 2.8 7.6s-.9 5.5-2.8 7.6M15.6 4.4c-1.9 2.1-2.8 4.6-2.8 7.6s.9 5.5 2.8 7.6" />
        <path d="M9.6 7.4l1 .2M10.4 10.2l1 .1M10.4 13.8l1-.1M9.6 16.6l1-.2M14.4 7.4l-1 .2M13.6 10.2l-1 .1M13.6 13.8l-1-.1M14.4 16.6l-1-.2" strokeWidth="1" />
      </>);
    case "wild_card":
      return (<>
        <rect x="5.8" y="3.2" width="12.4" height="17.6" rx="2.2" />
        <path d="M12 7.6l1.2 2.5 2.7.3-2 1.9.6 2.7L12 13.6 9.5 15l.6-2.7-2-1.9 2.7-.3z" />
      </>);
    case "free_hit":
      return (<>
        <path d="M4.6 12a7.4 7.4 0 1 0 2.2-5.3" />
        <path d="M4.4 3.8v3.6H8" />
        <path d="M12.4 8.6v3.6l2.4 1.6" />
      </>);
    case "twelfth_man":
      return (<>
        <path d="M2.8 8.8c3.1-1.1 6.2-.9 9.2 1.1 3-2 6.1-2.2 9.2-1.1-.3 4.6-2.6 7.2-5.4 7.2-1.6 0-2.9-.9-3.8-2.4-.9 1.5-2.2 2.4-3.8 2.4-2.8 0-5.1-2.6-5.4-7.2z" />
        <circle cx="8" cy="11.4" r="1.2" fill="currentColor" /><circle cx="16" cy="11.4" r="1.2" fill="currentColor" />
      </>);
  }
}

/** A booster icon. `tile` wraps it in a softly lit rounded tile for cards. */
export default function BoosterIcon({ power, className = "", tile = false, size }: {
  power: Power; className?: string; tile?: boolean; size?: number;
}) {
  const color = BOOSTER_COLOR[power];
  const svg = (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden className={tile ? "" : `inline-block align-[-0.14em] ${className}`}
      style={{ color, width: size ?? (tile ? 25 : "1em"), height: size ?? (tile ? 25 : "1em"), filter: `drop-shadow(0 0 6px ${color}66)` }}>
      <Glyph power={power} />
    </svg>
  );
  if (!tile) return svg;
  return (
    <span className={`inline-flex h-11 w-11 items-center justify-center rounded-2xl ${className}`}
      style={{ background: `radial-gradient(120% 120% at 30% 20%, ${color}33, ${color}0d 60%, transparent)`, boxShadow: `inset 0 0 0 1px ${color}55, 0 8px 24px -10px ${color}aa` }}>
      {svg}
    </span>
  );
}
