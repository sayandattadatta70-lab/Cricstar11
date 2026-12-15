// A real red leather cricket ball (cut from our own match-night photo). Rolls slowly; purely decorative.
export default function CricketBall({ size = 28, spin = true, className = "" }: { size?: number; spin?: boolean; className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img src="/ball.webp" alt="" aria-hidden width={size} height={size} draggable={false} decoding="async"
      className={`inline-block shrink-0 rounded-full drop-shadow-[0_6px_14px_rgba(200,16,46,.45)] ${spin ? "ball-spin" : ""} ${className}`}
      style={{ width: size, height: size }} />
  );
}
