-- Pickup leagues: a short draft of tentpoles, then one blind-bid pickup a week, and up to a few cuts a season.
-- Bids and cuts are roster transactions. See src/server/pickups.ts for the rules.
alter table roster_transactions drop constraint if exists roster_transactions_kind_check;
alter table roster_transactions add constraint roster_transactions_kind_check check (kind in ('swap', 'late_drop', 'claim', 'pickup', 'cut'));
alter table roster_transactions add column if not exists amount numeric(8, 2);  -- pickup: bid in $M; cut: refund in $M
alter table roster_transactions add column if not exists week_idx int;          -- pickup: the matchweek the bid was for
alter table roster_transactions add column if not exists rank int;              -- pickup: 1-3 preference (0 = free add); cut: 1 = tentpole
create index if not exists roster_transactions_pickup_idx on roster_transactions (season_id, kind, week_idx);

-- Pool leagues: totals include shared ranking bonuses (e.g. 2.5), so standings points are no longer whole numbers.
alter table standings_snapshots alter column points type numeric(10, 2);

-- The @handle from each member's profile, shown on award statuettes.
alter table profiles add column if not exists username text check (username is null or username ~ '^[a-z0-9_.]{3,20}$');
