import Link from "next/link";
import BoosterIcon from "@/components/BoosterIcon";
import { POWER_BLURB, POWER_LABEL, type Power } from "@/lib/powers";
import { POINTS, type Band, type PointsTable } from "@/lib/points";

export const metadata = { title: "Rules · CRICSTAR 11" };

const BOOSTERS: { key: Power; how: string[]; sample: { name: string; tag: string; boosted: boolean }[] }[] = [
  {
    key: "double_power",
    how: ["Every player in your XI scores double for that match.", "Stacks with captain and vice-captain: your captain scores 4x, your vice-captain 3x."],
    sample: [{ name: "Every player", tag: "2X", boosted: true }, { name: "Captain", tag: "4x", boosted: true }],
  },
  {
    key: "triple_captain",
    how: ["Your captain scores 3x instead of the usual 2x.", "Everyone else scores as normal (vice-captain 1.5x)."],
    sample: [{ name: "Captain", tag: "3X", boosted: true }, { name: "Everyone else", tag: "1x", boosted: false }],
  },
  {
    key: "foreign_2x",
    how: ["Every overseas player in your XI scores double for that match.", "Stacks with captain and vice-captain: an overseas captain scores 4x, an overseas vice-captain 3x."],
    sample: [{ name: "Overseas batter", tag: "OS 2X", boosted: true }, { name: "Indian bowler", tag: "1x", boosted: false }],
  },
  {
    key: "indian_2x",
    how: ["Every Indian player in your XI scores double for that match.", "Stacks with captain and vice-captain: an Indian captain scores 4x, an Indian vice-captain 3x."],
    sample: [{ name: "Indian all-rounder", tag: "IND 2X", boosted: true }, { name: "Overseas keeper", tag: "1x", boosted: false }],
  },
  {
    key: "wk_2x",
    how: ["Every wicketkeeper in your XI scores double for that match.", "Stacks with captain and vice-captain."],
    sample: [{ name: "Wicketkeeper", tag: "WK 2X", boosted: true }, { name: "Batter", tag: "1x", boosted: false }],
  },
  {
    key: "batter_2x",
    how: ["Every batter in your XI scores double for that match.", "All-rounders and wicketkeepers aren't batters for this booster (all-rounders have their own)."],
    sample: [{ name: "Batter", tag: "BAT 2X", boosted: true }, { name: "All-rounder", tag: "1x", boosted: false }],
  },
  {
    key: "ar_2x",
    how: ["Every all-rounder in your XI scores double for that match.", "Stacks with captain and vice-captain: an all-rounder captain scores 4x."],
    sample: [{ name: "All-rounder", tag: "AR 2X", boosted: true }, { name: "Bowler", tag: "1x", boosted: false }],
  },
  {
    key: "bowler_2x",
    how: ["Every bowler in your XI scores double for that match.", "All-rounders aren't bowlers for this booster (they have their own)."],
    sample: [{ name: "Bowler", tag: "BOWL 2X", boosted: true }, { name: "All-rounder", tag: "1x", boosted: false }],
  },
  {
    key: "wild_card",
    how: ["Make as many changes as you like before one match deadline, and none of them use a substitution.", "Your new team stays for the rest of the season. Can't be used before Match 1, when changes are already unlimited."],
    sample: [{ name: "Changes this deadline", tag: "FREE", boosted: true }, { name: "Afterwards", tag: "team stays", boosted: false }],
  },
  {
    key: "free_hit",
    how: ["Make as many changes as you like for one match, and none of them use a substitution.", "After that match your previous team comes back automatically. Can't be used before Match 1."],
    sample: [{ name: "This match", tag: "FREE", boosted: true }, { name: "Next match", tag: "old team back", boosted: false }],
  },
  {
    key: "twelfth_man",
    how: ["Pick one extra player from either team in the next match who isn't in your XI. He costs no credits and scores 2x.",
      "Completely secret: nobody else (not even admins) can see who you picked, or that you used it, until the match is completed. Then everyone in your leagues sees it.",
      "During the match only you see his points. Your team total and league rank count your 11 players live; his points are added to your total when the match ends.",
      "He's for that one match only: afterwards you carry on with your usual 11 players."],
    sample: [{ name: "??? Mystery player", tag: "12TH 2X", boosted: true }, { name: "Revealed after the match", tag: "", boosted: false }],
  },
];

// Bold section heading: the emoji stays in colour, the words get the gold display style.
function RulesHeading({ children }: { children: string }) {
  const [icon, ...rest] = children.split(" ");
  return (
    <h2 className="flex items-center gap-3">
      <span className="text-3xl sm:text-4xl" aria-hidden>{icon}</span>
      <span className="section-label !text-[1.9rem] sm:!text-[2.4rem]">{rest.join(" ")}</span>
    </h2>
  );
}

const sign = (n: number) => (n > 0 ? `+${n}` : `${n}`);
function Row({ k, v }: { k: string; v: number | string }) {
  const n = typeof v === "number" ? v : null;
  return (
    <div className="flex items-center justify-between gap-3 border-b border-white/[.06] py-1.5 last:border-0">
      <span>{k}</span>
      <b className={`tabular-nums ${n === null ? "text-ink" : n > 0 ? "text-win" : n < 0 ? "text-loss" : "text-ink"}`}>{n === null ? v : sign(n)}</b>
    </div>
  );
}
function PointsBlock({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-2xl border border-white/[.08] bg-black/20 p-4">
      <p className="mb-2 font-display text-sm font-extrabold uppercase tracking-[.12em] text-gold">{title}</p>
      {children}
    </div>
  );
}
function PointsTableView({ t, format }: { t: PointsTable; format: string }) {
  const bands = (b: Band[]) => b.map((x) => <Row key={x.label} k={x.label} v={x.pts} />);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <PointsBlock title="Every match">
        <Row k="In the official Playing XI" v={t.general.playingXI} />
        <Row k="Comes on as Impact / concussion sub" v={t.general.impactSub} />
        <Row k="Player of the Match" v={t.general.playerOfMatch} />
        <Row k="In the winning team (each player)" v={t.general.winningTeam} />
      </PointsBlock>
      <PointsBlock title="Batting">
        <Row k="Every run" v={t.batting.run} />
        <Row k="Four (bonus)" v={t.batting.four} />
        <Row k="Six (bonus)" v={t.batting.six} />
        {t.batting.milestones.map((m) => <Row key={m.at} k={`${m.at} runs`} v={m.pts} />)}
        <Row k={t.batting.duckForBowlers ? "Duck (any player)" : "Duck (not bowlers)"} v={t.batting.duck} />
      </PointsBlock>
      <PointsBlock title="Bowling">
        {t.bowling.dotBallsPerPoint > 0 && <Row k={t.bowling.dotBallsPerPoint === 1 ? "Every dot ball" : `Every ${t.bowling.dotBallsPerPoint} dot balls`} v={1} />}
        <Row k="Wicket (not run outs)" v={t.bowling.wicket} />
        <Row k="Bonus if LBW or bowled" v={t.bowling.lbwBowled} />
        {t.bowling.hauls.map((h) => <Row key={h.at} k={`${h.at}-wicket haul`} v={h.pts} />)}
        <Row k="Maiden over" v={t.bowling.maiden} />
        <Row k="Hat-trick" v={t.bowling.hatTrick} />
      </PointsBlock>
      <PointsBlock title="Fielding">
        <Row k="Catch" v={t.fielding.catch} />
        <Row k="3+ catches (bonus, once)" v={t.fielding.threeCatchBonus} />
        <Row k="Stumping" v={t.fielding.stumping} />
        <Row k="Run out, direct hit" v={t.fielding.runOutDirect} />
        <Row k="Run out, shared (each)" v={t.fielding.runOutShared} />
      </PointsBlock>
      <PointsBlock title={`Strike rate · ${t.batting.srMinBalls ? `min ${t.batting.srMinBalls} balls` : "from the first ball"} · ${t.batting.srForBowlers ? "every player" : "not bowlers"}`}>{bands(t.batting.strikeRate)}</PointsBlock>
      <PointsBlock title={`Economy (runs/over) · ${t.bowling.ecoMinOvers ? `min ${t.bowling.ecoMinOvers} overs` : "from the first over"}`}>{bands(t.bowling.economy)}</PointsBlock>
      <p className="text-xs text-muted sm:col-span-2">{format}: a duck scores the duck penalty only (no strike-rate points for that innings). Only the highest run milestone and the highest wicket haul count (a century earns +{t.batting.milestones.find((m) => m.at === 100)?.pts}, not every milestone on the way). Strike rates and economies between the listed bands score 0.</p>
    </div>
  );
}

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="card mt-5 scroll-mt-6 p-6">
      <RulesHeading>{title}</RulesHeading>
      <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink-2">{children}</div>
    </section>
  );
}

export default function Rules() {
  return (
    <div className="mx-auto max-w-3xl px-5 py-8">
      <p className="text-xs font-semibold uppercase tracking-[0.3em] text-cyan">How to play</p>
      <h1 className="mt-1 font-display text-4xl font-extrabold tracking-tight text-grad">Rules</h1>
      <p className="mt-2 text-sm text-ink-2">IPL 2027 · season-long fantasy. These rules are enforced by the app itself, so a team that breaks them can&apos;t be saved.</p>
      <nav className="mt-4 flex flex-wrap gap-2 text-xs">
        {[["team", "Your team"], ["subs", "Substitutions"], ["cvc", "Captain & VC"], ["boosters", "Boosters"], ["points", "Points"],
          ["locks", "Deadlines & privacy"], ["leagues", "Leagues & ranks"]].map(([id, t]) => (
          <a key={id} href={`#${id}`} className="chip">{t}</a>
        ))}
      </nav>

      <Section id="team" title="🏏 Your team">
        <p>Build <b className="text-ink">one team of 11 players for the whole season</b>, from all ten IPL squads.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Budget: <b className="text-ink">100 credits</b>. Each player has a credit price.</li>
          <li>At least <b className="text-ink">1 wicketkeeper, 3 batters, 1 all-rounder and 3 bowlers</b>.</li>
          <li>At most <b className="text-ink">4 overseas</b> players (so at least 7 Indian players).</li>
          <li>At most <b className="text-ink">6 players from any one IPL team</b>.</li>
          <li>Your team carries over from match to match. In each match, only your players who are in that match can score.</li>
        </ul>
      </Section>

      <Section id="subs" title="🔁 Substitutions">
        <ul className="list-disc space-y-1 pl-5">
          <li><b className="text-ink">Before Match 1:</b> unlimited changes.</li>
          <li><b className="text-ink">League stage:</b> 120 substitutions in total.</li>
          <li><b className="text-ink">Playoffs</b> (Qualifier 1 to the Final): 10 substitutions <b className="text-ink">plus every league substitution you didn&apos;t use</b>, carried forward.</li>
          <li>Only the <b className="text-ink">net change at each match deadline</b> counts. Swap a player out and back in before the deadline and it costs nothing.</li>
          <li>Joined late? You get the <b className="text-ink">full</b> allowance and all boosters. Your first team is free.</li>
          <li>Abandoned matches don&apos;t refund substitutions.</li>
        </ul>
      </Section>

      <Section id="cvc" title="⭐ Captain & vice-captain">
        <ul className="list-disc space-y-1 pl-5">
          <li>Captain scores <b className="text-gold">2x</b>, vice-captain <b className="text-cyan">1.5x</b>.</li>
          <li>You can change them before any match deadline. Changing captain or vice-captain doesn&apos;t use a substitution.</li>
          <li>Boosts multiply: an overseas captain with Foreign Player 2X on scores 2 × 2 = <b className="text-ink">4x</b>.</li>
        </ul>
      </Section>

      <section id="boosters" className="mt-5 scroll-mt-6">
        <div className="card p-6">
          <RulesHeading>⚡ Boosters</RulesHeading>
          <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2">
            <li>There are <b className="text-ink">11 boosters</b>. Each can be used <b className="text-ink">once per season</b>, in the league stage or the playoffs.</li>
            <li><b className="text-ink">One booster per match.</b> It applies only to the next match and doesn&apos;t carry over.</li>
            <li>Pick it on My Team before the deadline; you can change or remove it until then.</li>
            <li>Not refunded if the match is abandoned.</li>
            <li>Captain, vice-captain and boosters multiply all of a player&apos;s points, including Playing XI and Player of the Match. The winning-team bonus is <b className="text-ink">never</b> boosted.</li>
            <li>Once the match locks, your team is shown in your booster&apos;s theme to everyone in your leagues, and the players who get the boost carry its badge. (The 12TH MAN stays secret until the match ends.)</li>
          </ul>
        </div>
        <div className="mt-4 grid gap-4">
          {BOOSTERS.map((b) => (
            <div key={b.key} className={`card boost theme-${b.key} p-5`}>
              <div className="flex items-center gap-3">
                <BoosterIcon power={b.key} tile size={60} className="boost-icon" />
                <div>
                  <h3 className="font-display text-lg font-extrabold text-white">{POWER_LABEL[b.key]}</h3>
                  <p className="text-xs text-white/75">{POWER_BLURB[b.key]}</p>
                </div>
              </div>
              <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-white/85">
                {b.how.map((h) => <li key={h}>{h}</li>)}
              </ul>
              <div className="mt-4 grid gap-2 sm:grid-cols-2" aria-label="Example">
                {b.sample.map((s) => (
                  <div key={s.name} className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm ${s.boosted ? "bg-white/10" : "bg-black/25 text-white/50"}`}>
                    <span>{s.name}</span>
                    {s.tag && <span className={`boost-badge ${s.boosted ? `badge-${b.key}` : "text-white/50"}`}>{s.tag}</span>}
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>
      </section>

      <Section id="points" title="📊 Points">
        <p>Your players score from what they actually do in the match, using the table below. Captain scores <b className="text-ink">2x</b>, vice-captain <b className="text-ink">1.5x</b>, and boosters multiply on top. The winning-team bonus is never multiplied.</p>
        <p className="!mt-4 font-display text-base font-extrabold text-ink">T20 <span className="text-sm font-semibold text-ink-2">· IPL, T20 World Cup, Big Bash</span></p>
        <PointsTableView t={POINTS.T20} format="T20" />
        <p className="!mt-6 font-display text-base font-extrabold text-ink">ODI <span className="text-sm font-semibold text-ink-2">· ODI World Cup, Champions Trophy</span></p>
        <PointsTableView t={POINTS.ODI} format="ODI" />
        <ul className="!mt-4 list-disc space-y-1 pl-5">
          <li>Points follow the official final scorecard. Overthrow runs go to the batter; an overthrow boundary earns no boundary bonus.</li>
          <li>A run out by one fielder alone is a direct hit; otherwise the last two fielders to touch the ball get the shared points.</li>
          <li><b className="text-ink">Super Over: nothing counts.</b> Only points from the normal match are scored; runs, wickets and catches in a Super Over earn no points for anyone.</li>
          <li>Impact Players score for whatever they actually do; nobody is swapped automatically.</li>
          <li>Abandoned with no result: no points for anyone in that match.</li>
        </ul>
      </Section>

      <Section id="locks" title="🔒 Deadlines & privacy">
        <ul className="list-disc space-y-1 pl-5">
          <li>Your team locks at each match&apos;s <b className="text-ink">scheduled start time</b> (IST). Changes after that count for the following match.</li>
          <li><b className="text-ink">Before a match starts, nobody can see your team or any change you make</b>, not even admins.</li>
          <li>Once it starts, everyone in your leagues sees the team you locked for that match (never changes you make afterwards for later matches), your booster, and who picked which players.</li>
          <li>During and after a match, tap any player to see how many people in your private league picked him and who made him captain or vice-captain.</li>
          <li>The 12TH MAN is the exception: hidden until the match is completed.</li>
          <li><b className="text-ink">After the toss</b>, the Playing XIs and impact subs are marked everywhere: players show ▶ PLAYING, IMPACT SUB or NOT PLAYING, and My Team warns you if any of your players are left out.</li>
          <li>Your <b className="text-ink">display name</b> can be changed once per season. Your email comes from Google and can&apos;t be changed.</li>
        </ul>
      </Section>

      <Section id="leagues" title="👥 Leagues & rankings">
        <ul className="list-disc space-y-1 pl-5">
          <li>Start a private league and share its 6-letter code or invite link, or join a friend&apos;s.</li>
          <li>Leagues rank everyone by total season points.</li>
          <li><b className="text-ink">Live:</b> points and ranks update every 5 overs during a match (every 10 overs on double-header days), and the score itself updates more often.</li>
          <li>▲ and ▼ show how many places you moved since the last checkpoint: after the 1st innings and when the match&apos;s points are final.</li>
          <li>Points become <b className="text-ink">final</b> once the match is over and the Player of the Match has been announced.</li>
          <li>Free to play. No entry fees, no cash prizes.</li>
        </ul>
      </Section>

      <p className="mt-6 text-center text-xs text-muted">
        <Link href="/about" className="underline">About CRICSTAR 11</Link>
      </p>
    </div>
  );
}
