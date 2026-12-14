// Placeholder portrait until verified player images exist (see docs/PLAYER_ASSETS.md).
export default function PlayerAvatar({ name, color, size = 40 }: { name: string; color: string | null; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const c = color ?? "#26354B";
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-ink"
      style={{ width: size, height: size, fontSize: size * 0.34,
        background: `radial-gradient(circle at 30% 25%, ${c}aa, ${c}33 70%)`, boxShadow: `inset 0 0 0 1.5px ${c}` }}>
      {initials}
    </span>
  );
}
