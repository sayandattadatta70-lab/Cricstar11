# Security

- **Row Level Security on every table.**
  - Signed-in users can read reference data: tournaments, franchises, players, credits, fixtures.
  - Only admins can write it. `is_admin()` is checked in the database.
- **Fantasy teams:**
  - You can read only your own team.
  - There are no insert or update policies, so the only way to save a team is the `save_fantasy_team()` function.
  - That function checks the signed-in user, the lock time and every squad rule.
- **Lock:** teams can't be saved once `now() >= scheduled_start` or the match is no longer `upcoming`. The check runs on the database clock, not the browser's.
- **Admin flag:** a trigger stops users from changing their own `is_admin`. The first admin is set by hand in SQL (see DEPLOYMENT.md).
- **Audit log:** every team save and every fixture change. Only admins can read it.
- **Keys:** only the public anon key reaches the browser. There is no service-role key anywhere in the app.
- **Redirect safety:** the auth callback only follows same-site relative paths.
- **Tests:** `tests/db.test.ts` checks the following.
  - User B can't see User A's team.
  - Direct inserts into teams are refused.
  - Users can't change credits, create fixtures or make themselves admin.
  - Saves after the lock are refused.
