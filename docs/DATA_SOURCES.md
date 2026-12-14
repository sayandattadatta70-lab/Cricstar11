# Data sources and the live scoring plan

## Roster
- **Baseline:** the official IPL 2027 retention announcement on iplt20.com (184 players).
- **Provisional credits:**
  - 28 players are graded from IPL 2026 season leaderboards (top 15 run-scorers and top 15 wicket-takers)
  - the other 156 are estimates, marked `Estimate - review`
- **Roles:** unverified (`role_verified = false`) until checked.

## Live scores (Phase 4, decided 14 Dec 2026)
**Provider:** CricketData.org (formerly CricAPI), *Lifetime Free* plan, 100 calls a day. Its fantasy endpoints are paid only, so we call the regular scorecard endpoint and score the points ourselves.

**Pipeline:**

    CricketData.org scorecard
      → one server poller (Supabase Edge Function on a schedule)
      → raw snapshot stored
      → normalise and match to our player IDs
      → recompute every player's points from the full scorecard
      → store the breakdown, then the leaderboard
      → Supabase Realtime broadcast
      → users' screens

- **Recompute, don't increment.** Each new scorecard replaces the totals, so a repeated or corrected update can never count points twice.
- **Polling budget:** about one call every 2–3 minutes on one-match days, and every 5 minutes on double-headers. Pause during innings breaks, rain and after the result.
- **Honest freshness:** show LIVE, DELAYED or DATA UNAVAILABLE, with an "updated X min ago" timestamp.
- **Fallback:** an admin can enter or correct a scorecard by hand.
- **Faster option (owner approval needed):** the $5.99/month plan gives 2,000 calls a day, enough to poll about every 20 seconds.

## Not used
- **Sportmonks free plan:** it doesn't cover the IPL.
- **Scraping Cricbuzz, ESPN or Google:** it breaks their terms.
- **Several free accounts to multiply the quota:** not allowed.
