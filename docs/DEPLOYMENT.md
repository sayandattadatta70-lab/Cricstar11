# Deployment and environment setup

Everything below runs on free tiers. Nothing here needs a card.

## 1. Supabase project
**Already done (15 Dec 2026):** project `cricstar11` exists with all migrations applied, so skip to step 2. Its Google callback URL is `https://mvibzclvbhjbsogfjmtt.supabase.co/auth/v1/callback`.

For reference, or for a fresh project:
1. Create a free project at supabase.com and choose region **Mumbai (ap-south-1)**.
2. Open the SQL Editor and run these, in order:
   - `supabase/migrations/20261214000001_foundation.sql`
   - `supabase/seed.sql`

   Or use the CLI: `supabase db push`, then `psql < supabase/seed.sql`.
3. Copy two values from Project Settings → API:
   - Project URL → `NEXT_PUBLIC_SUPABASE_URL`
   - anon / publishable key → `NEXT_PUBLIC_SUPABASE_ANON_KEY`

   Never use the `service_role` key in this app.

Free-tier note: Supabase pauses free projects after about a week with no activity. Once the season starts, daily use keeps it awake. Before that, open the app once a week, or restore the project from the dashboard if it pauses.

## 2. Google login (Gmail only)
1. In Google Cloud Console, go to APIs & Services → Credentials and create an **OAuth client ID** of type *Web application*.
2. Under Authorised redirect URI, add `https://<your-project>.supabase.co/auth/v1/callback`.
3. In Supabase, go to Authentication → Providers → Google and paste the client ID and secret.
4. In Supabase, go to Authentication → URL Configuration:
   - Site URL: your Vercel URL, e.g. `https://cricstar11.vercel.app`
   - Redirect URLs: `https://cricstar11.vercel.app/auth/callback` and `http://localhost:3000/auth/callback`
5. Turn off the Email and Phone providers. We only use Google.

## 3. Make yourself admin (one time)
Sign in once, then run this in the SQL Editor:
```sql
update public.profiles set is_admin = true where email = 'you@gmail.com';
```
Users can never make themselves admin: a database trigger blocks it.

## 4. Vercel
1. Push the repo to GitHub, then import it in Vercel (Hobby plan is free).
2. Add the two `NEXT_PUBLIC_SUPABASE_*` variables.
3. Set Install Command to `npm install --legacy-peer-deps`.
4. Deploy, then put the final URL into step 2.4.

## Updating credits or the roster
Edit `data/ipl2027_retained_provisional.csv`, then run `npm run seed:generate`.

The generator refuses to write a seed that breaks the official retention baseline (184 players, 55 overseas, per-franchise counts).

For an already-live database, change `tournament_players` through the Supabase table editor, or wait for the roster admin screen in Phase 2. Don't reload the seed over live data.
