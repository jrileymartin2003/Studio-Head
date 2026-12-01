-- Studio Head: initial schema (Postgres / Supabase).
-- Conventions: uuid primary keys, UTC timestamps, dates for weekends (the Friday that opens the weekend).
-- The service role (used by cron jobs and API routes) bypasses RLS; clients only get read access via the policies below.

create extension if not exists pgcrypto;

-- ============================================================================ users
create table profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text not null check (char_length(display_name) between 1 and 40),
  created_at   timestamptz not null default now()
);

-- ============================================================================ leagues and teams
create table leagues (
  id             uuid primary key default gen_random_uuid(),
  name           text not null check (char_length(name) between 2 and 60),
  owner_id       uuid not null references profiles (id),
  max_teams      int  not null default 8 check (max_teams between 4 and 10),
  status         text not null default 'open' check (status in ('open', 'full', 'archived')),
  -- partial override of the defaults in src/lib/scoring.ts (boDivisor, boCap, windowWeekends, drawMargin, emphasis, ...)
  scoring_config jsonb not null default '{}'::jsonb,
  created_at     timestamptz not null default now()
);

create table league_teams (
  id          uuid primary key default gen_random_uuid(),
  league_id   uuid not null references leagues (id) on delete cascade,
  user_id     uuid not null references profiles (id),
  name        text not null check (char_length(name) between 2 and 40),
  join_order  int  not null check (join_order >= 1),
  created_at  timestamptz not null default now(),
  unique (league_id, user_id),
  unique (league_id, join_order)
);
create index league_teams_user_idx on league_teams (user_id);

-- ============================================================================ seasons and calendar
create table seasons (
  id            uuid primary key default gen_random_uuid(),
  league_id     uuid not null references leagues (id) on delete cascade,
  start_weekend date not null check (extract(isodow from start_weekend) = 5),   -- a Friday
  matchweeks    int  not null check (matchweeks between 1 and 60),
  cycles        int  not null default 1 check (cycles between 1 and 4),
  seed          int  not null,                                                   -- scheduler shuffle seed, kept for audit
  status        text not null default 'drafting' check (status in ('drafting', 'active', 'complete')),
  draft_order   jsonb not null default '[]'::jsonb,                              -- team ids, round-1 order
  rounds        int  not null default 8 check (rounds between 1 and 20),
  created_at    timestamptz not null default now()
);
create index seasons_league_idx on seasons (league_id, status);

create table matchweeks (
  id               uuid primary key default gen_random_uuid(),
  season_id        uuid not null references seasons (id) on delete cascade,
  idx              int  not null check (idx >= 0),
  weekend_start    date not null check (extract(isodow from weekend_start) = 5),
  lineup_locks_at  timestamptz not null,                                         -- Thursday 12:00 America/New_York
  status           text not null default 'open' check (status in ('open', 'locked', 'provisional', 'final')),
  unique (season_id, idx),
  unique (season_id, weekend_start)
);

-- ============================================================================ movies
create table movies (
  id             uuid primary key default gen_random_uuid(),
  tmdb_id        int  not null unique,
  title          text not null,
  release_date   date,                                                           -- US theatrical
  release_status text not null default 'scheduled'
                 check (release_status in ('scheduled', 'released', 'postponed', 'tbd', 'cancelled', 'out_of_season')),
  poster_path    text,
  genres         text[] not null default '{}',
  studio         text,
  category       text not null default 'Mid' check (category in ('Blockbuster', 'Sleeper Hit', 'Critics'' Pick', 'Mid')),
  budget         bigint check (budget is null or budget > 0),
  overview       text,
  "cast"         jsonb not null default '[]'::jsonb,
  trailer_key    text,                                                           -- YouTube video key
  updated_at     timestamptz not null default now()
);
create index movies_release_idx on movies (release_date);
create index movies_status_idx  on movies (release_status) where release_status in ('tbd', 'postponed', 'out_of_season');

create table movie_release_changes (
  id          uuid primary key default gen_random_uuid(),
  movie_id    uuid not null references movies (id) on delete cascade,
  kind        text not null check (kind in ('postponed', 'tbd', 'cancelled', 'out_of_season', 'moved_up', 'restored')),
  old_date    date,
  new_date    date,
  old_status  text not null,
  new_status  text not null,
  detected_at timestamptz not null default now()
);
create index movie_release_changes_movie_idx on movie_release_changes (movie_id, detected_at desc);

-- The draftable pool for one season. proj_opening_ww is frozen when the draft starts so the surprise bonus is fair.
create table season_movies (
  season_id        uuid not null references seasons (id) on delete cascade,
  movie_id         uuid not null references movies (id),
  proj_opening_ww  bigint check (proj_opening_ww is null or proj_opening_ww > 0),
  category         text not null check (category in ('Blockbuster', 'Sleeper Hit', 'Critics'' Pick', 'Mid')),
  primary key (season_id, movie_id)
);

-- ============================================================================ draft and rosters
create table draft_picks (
  id        uuid primary key default gen_random_uuid(),
  season_id uuid not null references seasons (id) on delete cascade,
  pick_no   int  not null check (pick_no >= 1),
  team_id   uuid not null references league_teams (id),
  movie_id  uuid not null references movies (id),
  made_at   timestamptz not null default now(),
  unique (season_id, pick_no),
  unique (season_id, movie_id)            -- one owner per movie per league
);

-- Current lineup: six active slots plus two bench spots. A manager edits this between Monday's run and Thursday's lock.
create table roster_slots (
  team_id     uuid not null references league_teams (id) on delete cascade,
  season_id   uuid not null references seasons (id) on delete cascade,
  movie_id    uuid not null references movies (id),
  slot        text not null check (slot in ('blockbuster', 'sleeper', 'critics', 'wildcard', 'flex1', 'flex2', 'bench')),
  bench_order int check (bench_order between 1 and 2),
  primary key (team_id, season_id, movie_id),
  check ((slot = 'bench') = (bench_order is not null))
);
create unique index roster_slots_one_per_slot on roster_slots (team_id, season_id, slot, coalesce(bench_order, 0));

-- ============================================================================ box office, reviews, scores
create table box_office_weekends (
  movie_id       uuid not null references movies (id) on delete cascade,
  weekend_start  date not null,
  weekend_index  int  not null check (weekend_index between 1 and 12),
  ww_weekend     numeric(14, 0) not null check (ww_weekend >= 0),
  ww_cumulative  numeric(14, 0) not null check (ww_cumulative >= 0),
  dom_cumulative numeric(14, 0) check (dom_cumulative is null or dom_cumulative >= 0),
  source         text not null,
  is_final       boolean not null default false,
  updated_at     timestamptz not null default now(),
  primary key (movie_id, weekend_start)
);

create table review_snapshots (
  id              uuid primary key default gen_random_uuid(),
  movie_id        uuid not null references movies (id) on delete cascade,
  critics_pct     int check (critics_pct between 0 and 100),
  audience_pct    int check (audience_pct between 0 and 100),
  audience_source text check (audience_source in ('rt', 'cinemascore', 'manual')),
  captured_at     timestamptz not null default now(),
  check (critics_pct is not null or audience_pct is not null)
);
create index review_snapshots_movie_idx on review_snapshots (movie_id, captured_at desc);

-- League-independent raw points. Each league applies its own emphasis multipliers when scoring fixtures.
create table movie_week_scores (
  movie_id       uuid not null references movies (id) on delete cascade,
  weekend_start  date not null,
  weekend_index  int  not null check (weekend_index between 1 and 12),
  bo_raw         numeric(8, 2) not null check (bo_raw >= 0),
  critic_raw     numeric(8, 2) not null check (critic_raw between 0 and 20),
  audience_raw   numeric(8, 2) not null check (audience_raw between 0 and 20),
  surprise       numeric(8, 2) not null check (surprise between 0 and 10),
  primary key (movie_id, weekend_start)
);

-- Staging tables for the manual provider (admin CSV import). A licensed feed would write box_office_weekends directly.
create table box_office_inputs (
  tmdb_id        int  not null,
  weekend_start  date not null,
  ww_weekend     numeric(14, 0) not null,
  ww_cumulative  numeric(14, 0) not null,
  dom_cumulative numeric(14, 0),
  is_final       boolean not null default false,
  primary key (tmdb_id, weekend_start)
);
create table review_inputs (
  tmdb_id         int primary key,
  critics_pct     int check (critics_pct between 0 and 100),
  audience_pct    int check (audience_pct between 0 and 100),
  audience_source text check (audience_source in ('rt', 'cinemascore', 'manual'))
);

-- ============================================================================ head-to-head
-- What actually scored: the manager's lineup after auto-subs, saved at lock so later edits cannot rewrite history.
create table lineup_snapshots (
  matchweek_id      uuid not null references matchweeks (id) on delete cascade,
  team_id           uuid not null references league_teams (id) on delete cascade,
  slot              text not null check (slot in ('blockbuster', 'sleeper', 'critics', 'wildcard', 'flex1', 'flex2', 'bench')),
  bench_order       int check (bench_order between 1 and 2),
  original_movie_id uuid references movies (id),   -- manager's choice
  movie_id          uuid references movies (id),   -- who scored (null = vacated, scores 0)
  subbed_in         boolean not null default false,
  check ((slot = 'bench') = (bench_order is not null))
);
create unique index lineup_snapshots_one_per_slot on lineup_snapshots (matchweek_id, team_id, slot, coalesce(bench_order, 0));

create table fixtures (
  id            uuid primary key default gen_random_uuid(),
  matchweek_id  uuid not null references matchweeks (id) on delete cascade,
  home_team     uuid not null references league_teams (id),
  away_team     uuid references league_teams (id),           -- null = bye
  home_score    numeric(8, 2),
  away_score    numeric(8, 2),
  home_bo       numeric(8, 2),
  home_review   numeric(8, 2),
  away_bo       numeric(8, 2),
  away_review   numeric(8, 2),
  result        text check (result in ('H', 'A', 'D')),
  status        text not null default 'scheduled' check (status in ('scheduled', 'provisional', 'final')),
  check (away_team is null or home_team <> away_team),
  check (away_team is not null or result is null)            -- byes have no result
);
create index fixtures_matchweek_idx on fixtures (matchweek_id);
create unique index fixtures_home_once on fixtures (matchweek_id, home_team);
create unique index fixtures_away_once on fixtures (matchweek_id, away_team) where away_team is not null;

-- Written by the Monday job after it recomputes from all scored fixtures (includes the head-to-head tiebreak).
create table standings_snapshots (
  season_id   uuid not null references seasons (id) on delete cascade,
  team_id     uuid not null references league_teams (id) on delete cascade,
  rank        int  not null,
  played      int  not null,
  won         int  not null,
  drawn       int  not null,
  lost        int  not null,
  pf          numeric(10, 2) not null,
  pa          numeric(10, 2) not null,
  pd          numeric(10, 2) not null,
  bo_pts      numeric(10, 2) not null,
  review_pts  numeric(10, 2) not null,
  points      int  not null,
  provisional boolean not null default false,
  updated_at  timestamptz not null default now(),
  primary key (season_id, team_id)
);

-- Live table straight from fixtures (points, point differential, points for). It skips the head-to-head tiebreak,
-- which the application applies when it writes standings_snapshots. Draw margin is passed in (league default 1.0).
create or replace function season_standings(p_season uuid, p_draw_margin numeric default 1.0)
returns table (team_id uuid, played int, won int, drawn int, lost int, pf numeric, pa numeric, pd numeric, points int)
language sql stable as $$
  with sides as (
    select f.home_team as team_id, f.home_score as own, f.away_score as opp
      from fixtures f join matchweeks m on m.id = f.matchweek_id
     where m.season_id = p_season and f.away_team is not null and f.status in ('provisional', 'final')
    union all
    select f.away_team, f.away_score, f.home_score
      from fixtures f join matchweeks m on m.id = f.matchweek_id
     where m.season_id = p_season and f.away_team is not null and f.status in ('provisional', 'final')
  ), scored as (
    select team_id, own, opp,
           case when (own = 0 and opp = 0) or abs(own - opp) <= p_draw_margin then 'D'
                when own > opp then 'W' else 'L' end as res
      from sides
  )
  select s.team_id,
         count(*)::int,
         count(*) filter (where res = 'W')::int,
         count(*) filter (where res = 'D')::int,
         count(*) filter (where res = 'L')::int,
         sum(own), sum(opp), sum(own) - sum(opp),
         (3 * count(*) filter (where res = 'W') + count(*) filter (where res = 'D'))::int
    from scored s
   group by s.team_id
   order by 9 desc, 8 desc, 6 desc;
$$;

-- ============================================================================ notifications and audit
create table notifications (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references profiles (id) on delete cascade,
  team_id    uuid references league_teams (id) on delete cascade,
  season_id  uuid references seasons (id) on delete cascade,
  movie_id   uuid references movies (id) on delete cascade,
  kind       text not null check (kind in ('swap_to_bench', 'info')),
  message    text not null,
  read_at    timestamptz,
  created_at timestamptz not null default now()
);
create index notifications_user_idx on notifications (user_id, created_at desc);

create table job_runs (
  id          uuid primary key default gen_random_uuid(),
  job         text not null,
  status      text not null check (status in ('running', 'ok', 'error')),
  detail      jsonb not null default '{}'::jsonb,
  started_at  timestamptz not null default now(),
  finished_at timestamptz
);
create index job_runs_job_idx on job_runs (job, started_at desc);

-- ============================================================================ row level security
create or replace function is_league_member(p_league uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from league_teams lt where lt.league_id = p_league and lt.user_id = auth.uid());
$$;

alter table profiles              enable row level security;
alter table leagues               enable row level security;
alter table league_teams          enable row level security;
alter table seasons               enable row level security;
alter table matchweeks            enable row level security;
alter table movies                enable row level security;
alter table movie_release_changes enable row level security;
alter table season_movies         enable row level security;
alter table draft_picks           enable row level security;
alter table roster_slots          enable row level security;
alter table box_office_weekends   enable row level security;
alter table review_snapshots      enable row level security;
alter table movie_week_scores     enable row level security;
alter table box_office_inputs     enable row level security;
alter table review_inputs         enable row level security;
alter table lineup_snapshots      enable row level security;
alter table fixtures              enable row level security;
alter table standings_snapshots   enable row level security;
alter table notifications         enable row level security;
alter table job_runs              enable row level security;

-- Everyone signed in can read the public catalog and scores.
create policy movies_read          on movies              for select to authenticated using (true);
create policy release_changes_read on movie_release_changes for select to authenticated using (true);
create policy box_office_read      on box_office_weekends for select to authenticated using (true);
create policy reviews_read         on review_snapshots    for select to authenticated using (true);
create policy week_scores_read     on movie_week_scores   for select to authenticated using (true);

-- Profiles: read your own and the profiles of people in your leagues; update only your own.
create policy profiles_self on profiles for select to authenticated
  using (id = auth.uid() or exists (
    select 1 from league_teams a join league_teams b on a.league_id = b.league_id
     where a.user_id = auth.uid() and b.user_id = profiles.id));
create policy profiles_update_self on profiles for update to authenticated using (id = auth.uid()) with check (id = auth.uid());

-- League data: members only.
create policy leagues_member      on leagues      for select to authenticated using (owner_id = auth.uid() or is_league_member(id));
create policy teams_member        on league_teams for select to authenticated using (is_league_member(league_id));
create policy seasons_member      on seasons      for select to authenticated using (is_league_member(league_id));
create policy matchweeks_member   on matchweeks   for select to authenticated
  using (exists (select 1 from seasons s where s.id = matchweeks.season_id and is_league_member(s.league_id)));
create policy season_movies_member on season_movies for select to authenticated
  using (exists (select 1 from seasons s where s.id = season_movies.season_id and is_league_member(s.league_id)));
create policy picks_member        on draft_picks  for select to authenticated
  using (exists (select 1 from seasons s where s.id = draft_picks.season_id and is_league_member(s.league_id)));
create policy rosters_member      on roster_slots for select to authenticated
  using (exists (select 1 from seasons s where s.id = roster_slots.season_id and is_league_member(s.league_id)));
create policy lineups_member      on lineup_snapshots for select to authenticated
  using (exists (select 1 from matchweeks m join seasons s on s.id = m.season_id
                  where m.id = lineup_snapshots.matchweek_id and is_league_member(s.league_id)));
create policy fixtures_member      on fixtures    for select to authenticated
  using (exists (select 1 from matchweeks m join seasons s on s.id = m.season_id
                  where m.id = fixtures.matchweek_id and is_league_member(s.league_id)));
create policy standings_member     on standings_snapshots for select to authenticated
  using (exists (select 1 from seasons s where s.id = standings_snapshots.season_id and is_league_member(s.league_id)));

-- Notifications: your own only.
create policy notifications_own on notifications for select to authenticated using (user_id = auth.uid());
create policy notifications_mark_read on notifications for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- No insert/update/delete policies elsewhere: all writes go through the API using the service role.
-- box_office_inputs, review_inputs and job_runs have RLS on with no policies, so only the service role can touch them.
