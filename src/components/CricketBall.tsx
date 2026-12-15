// A leather cricket ball with a stitched seam. Spins slowly (CSS), purely decorative.
export default function CricketBall({ size = 28, spin = true, className = "" }: { size?: number; spin?: boolean; className?: string }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} aria-hidden className={`${spin ? "ball-spin" : ""} ${className}`}>
      <defs>
        <radialGradient id="leather" cx="35%" cy="30%" r="75%">
          <stop offset="0" stopColor="#ff6b5e" />
          <stop offset=".45" stopColor="#c8102e" />
          <stop offset="1" stopColor="#5a0612" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="url(#leather)" />
      <path d="M14 8 C28 22 28 42 14 56" fill="none" stroke="#f4e6c8" strokeWidth="1.6" opacity=".9" />
      <path d="M18 6 C33 21 33 43 18 58" fill="none" stroke="#f4e6c8" strokeWidth="1.6" opacity=".9" />
      <path d="M16 7 C30.5 21.5 30.5 42.5 16 57" fill="none" stroke="#f4e6c8" strokeWidth="3.2" strokeDasharray="1.2 2.6" opacity=".85" />
      <ellipse cx="24" cy="18" rx="9" ry="5" fill="#fff" opacity=".18" transform="rotate(-30 24 18)" />
    </svg>
  );
}
