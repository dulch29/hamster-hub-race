-- Atomic round settlement RPC for 100+ concurrent players
-- Executes in <50ms in a single database transaction instead of N+1 client updates.

create or replace function public.settle_round(
  p_round_id text,
  p_judge_score integer
)
returns void
language plpgsql
security definer
as $$
declare
  v_round record;
  v_team record;
  v_bet record;
  v_player record;
  v_diff integer;
  v_tier text;
  v_multiplier numeric;
  v_payout integer;
  v_next_streak integer;
  v_grant_bonus boolean := false;
begin
  select * into v_round from public.rounds where id = p_round_id for update;
  if not found or v_round.status = 'settled' then
    return;
  end if;

  select * into v_team from public.teams where id = v_round.team_id;
  if found then
    update public.teams
      set judge_score = p_judge_score
      where id = v_team.id;
  end if;

  -- Evaluate each bet in this round
  for v_bet in select * from public.bets where round_id = p_round_id loop
    select * into v_player from public.players where id = v_bet.player_id for update;
    if not found then
      continue;
    end if;

    v_diff := abs(v_bet.predicted_score - p_judge_score);

    if v_diff = 0 then
      v_tier := 'jackpot';
      v_multiplier := least(8, 5 + greatest(0, v_player.streak));
      v_payout := v_bet.wager * v_multiplier::integer;
      v_next_streak := greatest(0, v_player.streak) + 1;
    elsif v_diff = 1 then
      v_tier := 'near';
      v_payout := ceil(v_bet.wager * 0.6)::integer;
      v_next_streak := greatest(0, v_player.streak) + 1;
    elsif v_diff = 2 then
      v_tier := 'close';
      v_payout := ceil(v_bet.wager * 0.25)::integer;
      v_next_streak := greatest(0, v_player.streak);
    else
      v_tier := 'miss';
      v_payout := 0;
      v_next_streak := 0;
    end if;

    update public.bets
      set tier = v_tier,
          payout = v_payout
      where id = v_bet.id;

    update public.players
      set coins = coins + v_payout,
          streak = v_next_streak,
          best_streak = greatest(best_streak, v_next_streak)
      where id = v_player.id;
  end loop;

  -- Check Track Bonus eligibility (+15 Coins to all players in presenting team's track)
  if p_judge_score >= 75 then
    v_grant_bonus := true;
  else
    select exists(
      select 1 from public.bets
      where round_id = p_round_id
        and abs(predicted_score - p_judge_score) <= 1
    ) into v_grant_bonus;
  end if;

  if v_grant_bonus and v_team.id is not null then
    update public.players
      set coins = coins + 15
      where track_id = v_team.track_id;
  end if;

  update public.rounds
    set status = 'settled',
        actual_score = p_judge_score,
        settled_at = now(),
        track_bonus_awarded = v_grant_bonus
    where id = p_round_id;
end;
$$;

grant execute on function public.settle_round(text, integer) to anon, authenticated;
