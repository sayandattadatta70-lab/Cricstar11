// Round face for lists. Shows the player's licensed photo when there is one,
// otherwise their initials on the team colour.
export default function PlayerAvatar({ name, color, photo, size = 40 }: {
  name: string; color: string | null; photo?: string | null; size?: number;
}) {
  const initials = name.split(/\s+/).filter(Boolean).map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const c = color ?? "#26354B";
  const ring = { width: size, height: size, boxShadow: `0 0 0 2px ${c}, 0 0 14px -2px ${c}99` };
  if (photo) {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={photo} alt="" loading="lazy" decoding="async" referrerPolicy="no-referrer"
        className="shrink-0 rounded-full object-cover object-[50%_18%]"
        style={{ ...ring, background: `radial-gradient(circle at 50% 35%, ${c}, ${c}55 70%)` }} />
    );
  }
  return (
    <span aria-hidden className="inline-flex shrink-0 items-center justify-center rounded-full font-display font-bold text-ink"
      style={{ ...ring, fontSize: size * 0.34, background: `radial-gradient(circle at 30% 25%, ${c}aa, ${c}33 70%)` }}>
      {initials}
    </span>
  );
}
