begin;

alter table public.teams add column coins integer not null default 0 check (coins >= 0);
alter table public.teams add column ticket_override text check (ticket_override in ('grant', 'revoke'));
alter table public.players add column tickets integer not null default 0 check (tickets >= 0);

create table public.coin_adjustments (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('player', 'team')),
  player_id text references public.players(id) on delete cascade,
  team_id text references public.teams(id) on delete cascade,
  delta integer not null check (delta <> 0),
  applied integer not null,
  reason text,
  created_at timestamptz not null default now(),
  check ((target_kind = 'player') = (player_id is not null)),
  check ((target_kind = 'team') = (team_id is not null))
);

create table public.ticket_adjustments (
  id uuid primary key default gen_random_uuid(),
  target_kind text not null check (target_kind in ('player', 'team')),
  player_id text references public.players(id) on delete cascade,
  team_id text references public.teams(id) on delete cascade,
  action text not null check (action in ('add', 'remove', 'grant', 'revoke', 'clear_override')),
  amount integer not null default 0 check (amount >= 0),
  created_at timestamptz not null default now(),
  check ((target_kind = 'player') = (player_id is not null)),
  check ((target_kind = 'team') = (team_id is not null)),
  check ((target_kind = 'player' and action in ('add', 'remove')) or (target_kind = 'team' and action in ('grant', 'revoke', 'clear_override') and amount = 0))
);

alter table public.coin_adjustments enable row level security;
alter table public.ticket_adjustments enable row level security;
revoke all on public.coin_adjustments, public.ticket_adjustments from anon, authenticated;
grant all on public.coin_adjustments, public.ticket_adjustments to service_role;

create function public.admin_adjust_coins(p_kind text, p_id text, p_delta integer, p_reason text default null)
returns integer language plpgsql security invoker set search_path = public as $$
declare v_old integer; v_new integer;
begin
  if p_delta is null or p_delta = 0 then raise exception 'Invalid delta'; end if;
  if p_kind = 'player' then
    select coins into v_old from public.players where id = p_id for update;
  elsif p_kind = 'team' then
    select coins into v_old from public.teams where id = p_id for update;
  else
    raise exception 'Invalid target kind';
  end if;
  if v_old is null then raise exception 'Target not found'; end if;
  v_new := greatest(0::bigint, v_old::bigint + p_delta::bigint)::integer;
  if p_kind = 'player' then
    update public.players set coins = v_new where id = p_id;
  else
    update public.teams set coins = v_new where id = p_id;
  end if;
  insert into public.coin_adjustments(target_kind, player_id, team_id, delta, applied, reason)
  values (p_kind, case when p_kind = 'player' then p_id end, case when p_kind = 'team' then p_id end, p_delta, v_new - v_old, nullif(trim(p_reason), ''));
  return v_new - v_old;
end $$;

create function public.admin_adjust_player_tickets(p_player text, p_delta integer)
returns integer language plpgsql security invoker set search_path = public as $$
declare v_old integer; v_new integer;
begin
  if p_delta is null or p_delta = 0 then raise exception 'Invalid delta'; end if;
  select tickets into v_old from public.players where id = p_player for update;
  if not found then raise exception 'Player not found'; end if;
  v_new := greatest(0::bigint, v_old::bigint + p_delta::bigint)::integer;
  update public.players set tickets = v_new where id = p_player;
  insert into public.ticket_adjustments(target_kind, player_id, action, amount)
  values ('player', p_player, case when p_delta > 0 then 'add' else 'remove' end, abs(v_new - v_old));
  return v_new;
end $$;

create function public.admin_set_team_ticket_override(p_team text, p_override text)
returns void language plpgsql security invoker set search_path = public as $$
begin
  if p_override is not null and p_override not in ('grant', 'revoke') then raise exception 'Invalid override'; end if;
  perform id from public.teams where id = p_team for update;
  if not found then raise exception 'Team not found'; end if;
  update public.teams set ticket_override = p_override where id = p_team;
  insert into public.ticket_adjustments(target_kind, team_id, action)
  values ('team', p_team, coalesce(p_override, 'clear_override'));
end $$;

revoke all on function public.admin_adjust_coins(text, text, integer, text) from public, anon, authenticated;
revoke all on function public.admin_adjust_player_tickets(text, integer) from public, anon, authenticated;
revoke all on function public.admin_set_team_ticket_override(text, text) from public, anon, authenticated;
grant execute on function public.admin_adjust_coins(text, text, integer, text) to service_role;
grant execute on function public.admin_adjust_player_tickets(text, integer) to service_role;
grant execute on function public.admin_set_team_ticket_override(text, text) to service_role;

create function public.protect_admin_ticket_fields()
returns trigger language plpgsql security invoker set search_path = public as $$
begin
  if current_user not in ('anon', 'authenticated') then return new; end if;
  if tg_table_name = 'players' then
    if tg_op = 'INSERT' then
      if new.tickets <> 0 then raise exception 'Admin required'; end if;
    elsif new.tickets is distinct from old.tickets then raise exception 'Admin required';
    end if;
  else
    if tg_op = 'INSERT' then
      if new.coins <> 0 or new.ticket_override is not null then raise exception 'Admin required'; end if;
    elsif new.coins is distinct from old.coins or new.ticket_override is distinct from old.ticket_override then
      raise exception 'Admin required';
    end if;
  end if;
  return new;
end $$;

create trigger protect_player_tickets before insert or update on public.players for each row execute function public.protect_admin_ticket_fields();
create trigger protect_team_rewards before insert or update on public.teams for each row execute function public.protect_admin_ticket_fields();

commit;
