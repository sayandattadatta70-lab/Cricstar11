# CRICSTAR 11

Free-to-play fantasy cricket for private leagues. IPL 2027 first.

**Stack:** Next.js 15 (App Router, TypeScript, Tailwind) · Supabase (Postgres, Auth, Row Level Security) · Vercel.

## What works now (Phase 1)

- Google sign-in (Gmail only), with sessions that persist across devices
- Tournament hub: IPL 2027 plus three Coming Soon ICC tournaments
- IPL 2027 retained roster: 184 players, 10 franchises, provisional credits
- Fixtures list (admins add official fixtures)
- Squad builder for each match, with live rule checks, captain and vice-captain, save and edit until the lock
- All rules enforced in the database, not just in the browser:
  - exactly 11 players, 100 credits
  - max 4 overseas, min 7 Indian
  - at least 1 WK, 3 BAT, 1 AR and 3 BOWL
  - max 6 players from one team
  - only players from the two teams in the match
  - locks at the scheduled start
- Admin page: add fixtures and change match status (all changes audited)

## Run it

```bash
cp .env.example .env.local   # fill in your Supabase URL + anon key
npm install --legacy-peer-deps
npm run dev                  # http://localhost:3000
npm test                     # 25 tests: rules + real migration in in-memory Postgres
```

Full setup (Supabase project, Google OAuth, Vercel) is in [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md).

## Project map

| Path | What |
|---|---|
| `supabase/migrations/` | Database schema, rule enforcement and RLS |
| `supabase/seed.sql` | Generated from `data/` by `npm run seed:generate` (validates the 184 baseline) |
| `data/ipl2027_retained_provisional.csv` | Roster + provisional credits (edit here, then regenerate) |
| `src/lib/rules.ts` | Squad rules for instant feedback (server repeats them) |
| `src/app/match/[id]/SquadBuilder.tsx` | Squad builder screen |
| `docs/` | Status, schema, roster, security, data sources, deployment |
