begin;
alter table public.teams drop constraint teams_track_id_check;
alter table public.teams add constraint teams_track_id_check check (track_id in ('unity_3d', 'unity_2d', 'webapp', 'roblox', 'portfolio'));
alter table public.players drop constraint players_track_id_check;
alter table public.players add constraint players_track_id_check check (track_id in ('unity_3d', 'unity_2d', 'webapp', 'roblox', 'portfolio'));
commit;
