import type { Power } from "@/lib/powers";

// Emoji flags don't render on Windows, so the Indian booster gets a drawn tricolour.
export default function BoosterIcon({ power, className = "" }: { power: Power; className?: string }) {
  if (power === "indian_2x") {
    return (
      <svg viewBox="0 0 24 24" className={`inline-block h-[1em] w-[1em] align-[-0.12em] ${className}`} aria-hidden>
        <clipPath id="tri"><circle cx="12" cy="12" r="11" /></clipPath>
        <g clipPath="url(#tri)">
          <rect width="24" height="8" fill="#FF9933" /><rect y="8" width="24" height="8" fill="#fff" /><rect y="16" width="24" height="8" fill="#138808" />
          <circle cx="12" cy="12" r="2.6" fill="none" stroke="#000080" strokeWidth="1" />
        </g>
        <circle cx="12" cy="12" r="11" fill="none" stroke="rgba(255,255,255,.6)" strokeWidth="1" />
      </svg>
    );
  }
  return <span className={className} aria-hidden>{power === "foreign_2x" ? "✈️" : "🤫"}</span>;
}
