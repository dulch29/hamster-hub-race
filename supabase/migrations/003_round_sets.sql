-- Support 4-track synchronized Sets (each Set starts all 4 tracks together)
alter table public.rounds
  add column if not exists set_number integer not null default 1;
