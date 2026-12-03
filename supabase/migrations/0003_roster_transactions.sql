-- Roster moves after the draft: swaps, late drops and claims. See src/server/moves.ts for the rules.
create table roster_transactions (
  id           uuid primary key default gen_random_uuid(),
  season_id    uuid not null references seasons (id) on delete cascade,
  team_id      uuid not null references league_teams (id) on delete cascade,
  kind         text not null check (kind in ('swap', 'late_drop', 'claim')),
  movie_out_id uuid not null references movies (id),
  movie_in_id  uuid references movies (id),
  status       text not null check (status in ('done', 'listed', 'claimed', 'expired', 'pending', 'won', 'lost')),
  created_at   timestamptz not null default now()
);
create index roster_transactions_season_idx on roster_transactions (season_id, created_at);
alter table roster_transactions enable row level security;
