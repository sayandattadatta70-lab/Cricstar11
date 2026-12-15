-- 11th booster (owner, 15 Dec 2026): All-rounder 2X — every all-rounder in the XI scores double. Once per season.
alter table public.team_versions drop constraint if exists team_versions_booster_check;
alter table public.team_versions add constraint team_versions_booster_check check (booster in (
  'double_power', 'triple_captain', 'wk_2x', 'batter_2x', 'ar_2x', 'bowler_2x', 'foreign_2x', 'indian_2x',
  'wild_card', 'free_hit', 'twelfth_man'));

update public.tournament_rule_versions set is_active = false where tournament_id = 'ipl-2027' and is_active;
insert into public.tournament_rule_versions (tournament_id, version, rules, is_active, approved_note)
select 'ipl-2027', 6,
  jsonb_set(jsonb_set(rules, '{boosters,usesPerSeason,ar_2x}', '1'), '{multipliers,ar_2x}', '2'),
  true, 'Owner 15 Dec 2026: added All-rounder 2X'
from public.tournament_rule_versions where tournament_id = 'ipl-2027' and version = 5;
