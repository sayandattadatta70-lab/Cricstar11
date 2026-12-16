# Scoring engine

**What runs:** Supabase Edge Function `score-tick` (source: `supabase/functions/score-tick/index.ts`, shared logic in `src/lib/engine.ts` + `points.ts` + `powers.ts`, copied in by `node scripts/bundle-engine.mjs`).

**When:** pg_cron calls it every minute (`supabase/setup/engine_cron.sql`). It only calls CricketData when a linked match is due:
- free CricketData plan (100 requests/day): a cheap score check (1 request) tracks the overs, and the full player scorecard (10 requests) is fetched every **5 overs** on a single-match day and every **10 overs** on a double-header day (IST date), plus once more when the match ends;
- CricketData blocks Supabase Edge servers, so requests go through the database (`engine_api`, key kept in Vault);
- one extra "settle" call 10 minutes after the match ends (final scorecard);
- never on days without a live match. Stops one request short of the daily limit (free plan: 100/day).

**Each poll:** scorecard → per-player real numbers (normal match only; Super Over ignored) → fantasy points (`points.ts`) → every user's match total with captain/VC/boosters (`engine_teams` = the team locked at the start) → `match_points`. League tables read `match_points`, so **ranks move on every poll**. Rank arrows: snapshot after the 1st innings and when points are final.

**Final:** when the match has ended, the settle call is done and the **Player of the Match** is set (from CricketData if it provides it, otherwise chosen on the Admin page). Abandoned (set on Admin): 0 points for everyone.

**Secrets:** `CRICKETDATA_API_KEY` is an Edge Function secret (Supabase dashboard → Edge Functions → Secrets), pasted by the owner. The cron secret is generated inside Postgres (Vault) and never leaves it. The service-role key exists only inside the Edge Function runtime, never in the web app.

**Admin page:** paste the CricketData series id → "Link fixtures" (1 request); or paste a match id per fixture. Pick the Player of the Match → "Save & recalculate". The log shows requests used today and any player names it couldn't match.

**Known gaps (check with the first real scorecard):** Playing XI (+4) is taken from everyone appearing in the scorecard unless `matches.playing_xi` is set; players in the XI who neither bat, bowl nor field may miss +4. Dot balls are not scored. Hat-tricks are not detected automatically.
