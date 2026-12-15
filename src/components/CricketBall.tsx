// A real red leather cricket ball (cut from our own match-night photo). Rolls slowly; purely decorative.
export default function CricketBall({ size = 28, spin = true, className = "" }: { size?: number; spin?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/ball.webp?v=2" alt="" aria-hidden width={size} height={size} draggable={false} decoding="async"
      className={`inline-block shrink-0 rounded-full drop-shadow-[0_0_12px_rgba(255,90,70,.55)] ${spin ? "ball-spin" : ""} ${className}`}
      style={{ width: size, height: size }} />
  );
}
