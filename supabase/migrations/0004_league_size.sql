-- Leagues can now have from 2 to 10 studios (was 4 to 10). The commissioner can change the size until the draft starts.
alter table leagues drop constraint if exists leagues_max_teams_check;
alter table leagues add constraint leagues_max_teams_check check (max_teams between 2 and 10);

-- A two-studio league has one matchweek per round-robin cycle, so a season needs many more cycles to run a full year of weekends.
alter table seasons drop constraint if exists seasons_cycles_check;
alter table seasons add constraint seasons_cycles_check check (cycles between 1 and 20);
