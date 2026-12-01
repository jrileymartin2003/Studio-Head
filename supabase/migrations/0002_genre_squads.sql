-- Genre squads: movies are grouped by genre and squad slots are configurable per league (leagues.scoring_config.rules).
alter table movies drop constraint if exists movies_category_check;
alter table season_movies drop constraint if exists season_movies_category_check;
alter table roster_slots drop constraint if exists roster_slots_slot_check;
alter table lineup_snapshots drop constraint if exists lineup_snapshots_slot_check;
alter table movies alter column category set default 'Other';
update movies set category = 'Other' where category in ('Blockbuster', 'Sleeper Hit', 'Critics'' Pick', 'Mid');
update season_movies set category = 'Other' where category in ('Blockbuster', 'Sleeper Hit', 'Critics'' Pick', 'Mid');
alter table movies add constraint movies_category_check check (category in ('Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy', 'Other'));
alter table season_movies add constraint season_movies_category_check check (category in ('Action & Adventure', 'Comedy', 'Drama', 'Horror & Thriller', 'Sci-Fi & Fantasy', 'Other'));
