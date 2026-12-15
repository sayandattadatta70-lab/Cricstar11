import CricketBall from "./CricketBall";

// Big, bold section title used on the landing pages (BOOSTERS, PRIVATE LEAGUES, HOW IT WORKS…).
export default function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-3 sm:gap-4">
      <CricketBall size={34} />
      <span className="section-label">{children}</span>
      <span aria-hidden className="h-px flex-1 bg-gradient-to-r from-gold/60 via-cyan/30 to-transparent" />
    </div>
  );
}
