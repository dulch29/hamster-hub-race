begin;
create table public.track_settings (
  track_id text primary key check (track_id in ('unity_3d','unity_2d','webapp','roblox','portfolio')),
  enabled boolean not null default true
);
insert into public.track_settings(track_id) values ('unity_3d'),('unity_2d'),('webapp'),('roblox'),('portfolio');
alter table public.track_settings enable row level security;
create policy "Public read track settings" on public.track_settings for select using (true);
grant select on public.track_settings to anon, authenticated;
revoke insert, update, delete on public.track_settings from anon, authenticated;
grant all on public.track_settings to service_role;
alter publication supabase_realtime add table public.track_settings;

create function public.admin_set_track_enabled(p_track text, p_enabled boolean)
returns void language plpgsql security invoker set search_path = public as $$
begin
  lock table public.track_settings in exclusive mode;
  if p_enabled is null or not exists(select 1 from public.track_settings where track_id = p_track) then raise exception 'Invalid track'; end if;
  if not p_enabled then
    if (select count(*) from public.track_settings where enabled and track_id <> p_track) = 0 then raise exception 'ต้องเปิดอย่างน้อย 1 สาย'; end if;
    if exists(select 1 from public.rounds r join public.teams t on t.id = r.team_id where t.track_id = p_track and r.status in ('open','locked','revealing')) then raise exception 'กรุณาจบรอบของสายนี้ก่อนปิด'; end if;
  end if;
  update public.track_settings set enabled = p_enabled where track_id = p_track;
end $$;
revoke all on function public.admin_set_track_enabled(text,boolean) from public, anon, authenticated;
grant execute on function public.admin_set_track_enabled(text,boolean) to service_role;

create function public.check_track_enabled()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if exists(select 1 from public.track_settings where track_id = new.track_id and not enabled) then raise exception 'สายนี้ปิดอยู่'; end if;
  return new;
end $$;
create trigger check_player_track before insert on public.players for each row execute function public.check_track_enabled();
create trigger check_team_track before insert on public.teams for each row execute function public.check_track_enabled();
create function public.check_round_track_enabled()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if exists(select 1 from public.teams t join public.track_settings s on s.track_id = t.track_id where t.id = new.team_id and not s.enabled) then raise exception 'สายนี้ปิดอยู่'; end if;
  return new;
end $$;
create trigger check_round_track before insert on public.rounds for each row execute function public.check_round_track_enabled();
commit;
