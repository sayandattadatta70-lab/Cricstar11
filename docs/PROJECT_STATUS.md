# Project status

_Last updated: 15 Dec 2026._

## Live infrastructure
- **Supabase project:** `cricstar11` (ref `mvibzclvbhjbsogfjmtt`), Mumbai, free plan, URL `https://mvibzclvbhjbsogfjmtt.supabase.co`.
- **Migrations applied:**
  - `foundation`
  - `seed_ipl_2027_retained`: 184 players, 55 overseas, 14 traded; all franchise counts verified in the live database
  - `harden_functions`
- **Security advisor:** two intended warnings remain. Signed-in users need `save_fantasy_team()` and `is_admin()`.
- **`.env.local`** points the app at this project (publishable key only).
- **Live app:** https://cricstar11.vercel.app (Vercel Hobby, team `sayan-datta1`). Auto-deploys on every push to `main` of GitHub `sayandattadatta70-lab/Cricstar11`.
- **Google login:**
  - Google Cloud project "My First Project", client "CRICSTAR 11 web", published to production.
  - Supabase Google provider is on.
  - Site URL and redirect URLs are set.
  - Verified end to end on 15 Dec 2026.
- **First admin:** sayandatta.datta70@gmail.com.
- **Housekeeping:** the first Google client secret (ending d87) was never used and can be disabled in Google Cloud. Keep the one ending wFhc.

## Done
- **Phase 1 foundation:**
  - Next.js app with the CRICSTAR dark design system
  - Desktop sidebar and mobile bottom navigation
  - Google sign-in
  - Profile page (display name, sign out)
- **Database:**
  - tables for profiles, tournaments, versioned rules, franchises, permanent player identities, tournament player pools, franchise history, matches, fantasy teams and the audit log
  - Row Level Security on every table
- **Squad rules enforced on the server** by `save_fantasy_team()` (owner-confirmed 14 Dec 2026):
  - 11 players, 100 credits
  - max 4 overseas, min 7 Indian
  - min 1 WK, 3 BAT, 1 AR and 3 BOWL
  - max 6 from one team
  - players only from the two teams in the match
  - lock at the scheduled start
- **Roster:**
  - 184 retained players (55 overseas, 14 traded) seeded and validated against the official baseline
  - every player has a permanent ID (`PLR-0001`…)
  - franchise history recorded
- **Squad builder:**
  - filters (role, team, Indian/overseas, search)
  - live counters, with a reason shown when a pick is blocked
  - captain and vice-captain step
  - save and edit until lock, then read-only
- **Admin:** add official fixtures (IST) and change match status, all audited.

## Tests run (14 Dec 2026)
| Suite | Result |
|---|---|
| `tests/rules.test.ts`: squad rules | 9/9 passed |
| `tests/db.test.ts`: real migration + seed in PGlite | 16/16 passed |
| `next build` (production) | passed |
| Live DB checks (15 Dec): row counts, RLS on all tables, function permissions | passed |
| `eslint` | clean |
| Visual check (mobile 390px, desktop 1280px), with sample data | done; sticky-bar issues fixed |

**Not yet tested:**
- Google login end to end. It needs your Supabase project and Google OAuth client.
- Load testing with 60 users.

## Owner decisions needed
1. **Credits:** final values for all 249 available players. The 68 auction buys (16 Dec, migration 021) have proposed estimates marked "Estimate - review"; 156 of the retained players' values are also estimates. New buys still need roles verified and face photos.
2. **Roles:** verify the primary role of each player. The role minimums depend on it.
3. **Scoring table:** points per run, wicket and so on, plus the captain and vice-captain multipliers. Nothing is invented yet.
4. **Super Powers and the 12TH MAN:** how the multipliers stack.
5. **Paid data plan:** stay on the free CricketData.org plan (updates every 2–5 minutes) or pay $5.99/month (about every 20 seconds).

## Next (Phase 2 onwards)
- Roster admin (transfers, auction buys, credits, roles), then load the post-auction squads
- Private leagues: create, invite code or link, join, leaderboard
- Scoring engine + CricketData.org poller + realtime updates (see DATA_SOURCES.md)
- Super Powers, secret 12TH MAN, immutable lock snapshots
- Match Centre, Stats Centre, analytics

## 15 Dec 2026 — glass redesign, face cards, leagues (live)
- **Stadium Night** glass theme: deep navy frosted panels, electric cyan, IPL gold (`src/app/globals.css`).
- **Face cards**: 66 of 184 players have free-licensed Wikimedia Commons photos (CC, public domain, GODL-India),
  each checked by eye, credited on the card with a link to the source page (`data/player_photos.psv`,
  `scripts/generate-photo-migration.mjs`). 4 are marked "Check these" (KL Rahul, Rinku Singh, Bhuvneshwar Kumar,
  Rasikh Dar). 118 show initials until an admin uploads a photo in Admin → Player photos (bucket `player-photos`, admin-only writes).
- **Private leagues**: create, 6-letter invite code, WhatsApp/share link `/join/CODE`, season leaderboard.
  Members-only RLS; joining only through `join_league`; points (`fantasy_teams.total_points`) only writable by the scoring engine.
- Tests: 34 passing (PGlite runs all four migrations).
- Next: Super Powers + 12TH MAN, scoring engine (points table for owner approval), CricketData.org poller.
- Photos: 71 licensed (5 more found by searching Commons directly), all cut out to head-and-shoulders on team colours
  (Admin → Cut-out faces; originals kept in `image_original_url`). 113 players get a team-style card (role icon, initials, team colours).
  For review: KL Rahul, Rinku Singh, Bhuvneshwar Kumar, Rasikh Dar, Krunal Pandya, Ryan Rickelton, Tilak Varma.

## Super Powers and the secret 12TH MAN (live, 15 Dec)
Owner rules: Foreign 2X, Indian 2X and 12TH MAN each once per season, league matches only; captain 2x, VC 1.5x;
boosts multiply (overseas captain + Foreign 2X = 4x); 12TH MAN exactly 2x, outside the XI, no credits.
Claude's defaults (in rule version 2, changeable): one power per match; abandoned match returns the power.
12TH MAN stored in `fantasy_team_twelfth_man` (owner-only RLS, no admin access, never in the audit log),
revealed to league-mates by `twelfth_man_reveals` only after the match is marked completed.
Admin sets each fixture's stage (League / Qualifier 1 / Eliminator / Qualifier 2 / Final). Tests: 45 passing.

## Season-long format (live, 15 Dec) — replaces per-match teams
One team for the whole season (`/team`); only players in that day's match score. Subs: unlimited before Match 1,
120 for the league stage, then 10 for the playoffs (no carry-over), net change counted at each match deadline.
Late joiners get the full allowance. Boosters: Foreign 2X, Indian 2X, 12TH MAN (once each, one per match, league
and playoffs, no refund if abandoned). Max 6 per real team. Rule version 3. Tables: `team_versions` (one row per
deadline window; the team for a match = last version saved before its start), `team_version_twelfth_man`,
`match_points` (scoring engine). Booster list to be finalised with the owner (ideas: Double Power, Triple Captain,
WK/Bowler/Batter 2X, Overseas 2X, Wild Card, Free Hit, 12TH MAN). Tests: 47 passing.
- About page (`/about`, public): "Created by Sayan Datta"; linked from the sidebar, Profile and login.
- Photo search round 3: other-language Wikipedias (613 pages via Wikidata sitelinks), Openverse (Commons + Flickr),
  direct Commons file names. +2 (Sai Kishore, Saurabh Dubey) → 73 photos. Rejected: 5 files deleted from Commons
  (Brevis, Noor Ahmad, Stubbs, Omarzai, Abhishek Sharma), Riyan Parag (unlicensed franchise promo), Livingstone/
  Harshal Patel (distant, Harshal non-commercial), Tom Banton (doubtful stock), same-name people.

## 15 Dec evening (live)
- Unused league subs carry into the playoffs (10 + leftover). Rule version 4.
- Points confirmed so far: Playing XI +4, each player in the winning team +4 (never multiplied), Player of the Match +20.
- `/rules` page: every rule, animated booster cards. Booster themes (`.boost .theme-*`) on team cards; eligible players
  get a booster badge. After lock, `match_teams()` shows every league-mate's team (12TH MAN hidden until completed),
  with "also picked by" under each player.
- Rank ▲▼: `leaderboard_snapshots` + `take_points_snapshot(match, 'innings_1'|'final')` (Admin buttons now; scoring
  engine later); `league_standings` returns `movement`. Tests: 49 passing.
- Declined: scraping unlicensed photos from Facebook/Instagram (copyright).
- All 10 boosters (rule version 5), once each: Double Power, Triple Captain, Overseas 2X, Indian Players 2X,
  Wicketkeeper/Batter/Bowler 2X, Wild Card (free changes, team stays), Free Hit (free changes for one match, old team
  returns — baseline/current/match_teams skip a past Free Hit version), Secret 12TH MAN. Wild Card/Free Hit blocked
  before Match 1. Each has its own animated theme and badge. Tests: 55 passing.
- "Created by Sayan Datta" now appears only on the About page; elsewhere just "About".
- 11th booster: All-rounder 2X (rule version 6).
- Installable web app (PWA): manifest, icons (scripts/make-icons.py), service worker with offline page, Install button on login/home/profile (iPhone shows Add to Home Screen steps).
