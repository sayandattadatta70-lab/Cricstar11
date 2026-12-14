# Project status

_Last updated: 14 Dec 2026, end of Phase 1._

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
| `eslint` | clean |
| Visual check (mobile 390px, desktop 1280px), with sample data | done; sticky-bar issues fixed |

**Not yet tested:**
- Google login end to end. It needs your Supabase project and Google OAuth client.
- Load testing with 60 users.

## Owner decisions needed
1. **Credits:** final values for all 184 players, plus the auction buys from 16 Dec. 156 of the current values are estimates.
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
