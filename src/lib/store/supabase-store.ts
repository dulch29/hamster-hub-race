"use client";

import { createClient, RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import {
  calculateTrackBonusEligibility,
  evaluateBet,
  INITIAL_COINS,
  rollBailoutReward,
  TRACK_BONUS_COINS,
} from "@/lib/game-engine";
import {
  Bet,
  CheerEvent,
  CheerKind,
  CrowdState,
  GameSnapshot,
  Player,
  Round,
  Team,
  TrackId,
} from "@/types/game";
import {
  CheerListener,
  CrowdListener,
  GameStore,
  SAMPLE_TEAMS,
  StoreListener,
  uid,
} from "./types";

interface DbTeam {
  id: string;
  name: string;
  track_id: TrackId;
  judge_score: number | null;
  order_index: number;
}

interface DbPlayer {
  id: string;
  nickname: string;
  track_id: TrackId;
  avatar_index?: number;
  coins: number;
  streak: number;
  best_streak: number;
  last_bailout_round_id: string | null;
  created_at: string;
}

interface DbRound {
  id: string;
  team_id: string;
  status: Round["status"];
  actual_score: number | null;
  opened_at: string;
  settled_at: string | null;
  track_bonus_awarded: boolean;
}

interface DbBet {
  id: string;
  round_id: string;
  player_id: string;
  predicted_score: number;
  wager: number;
  payout: number | null;
  tier: Bet["tier"] | null;
  created_at: string;
}

export class SupabaseGameStore implements GameStore {
  readonly mode = "supabase" as const;
  private client: SupabaseClient;
  private listeners = new Set<StoreListener>();
  private cheerListeners = new Set<CheerListener>();
  private crowdListeners = new Set<CrowdListener>();
  private channel: RealtimeChannel | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  async getSnapshot(): Promise<GameSnapshot> {
    const [teamsRes, playersRes, roundsRes, betsRes] = await Promise.all([
      this.client.from("teams").select("*").order("order_index", { ascending: true }),
      this.client.from("players").select("*").order("coins", { ascending: false }),
      this.client.from("rounds").select("*").order("opened_at", { ascending: true }),
      this.client.from("bets").select("*"),
    ]);

    const teams: Team[] = ((teamsRes.data ?? []) as DbTeam[]).map((t) => ({
      id: t.id,
      name: t.name,
      trackId: t.track_id,
      judgeScore: t.judge_score,
      orderIndex: t.order_index,
    }));

    const players: Player[] = ((playersRes.data ?? []) as DbPlayer[]).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      trackId: p.track_id,
      avatarIndex: p.avatar_index ?? 1,
      coins: p.coins,
      streak: p.streak,
      bestStreak: p.best_streak,
      lastBailoutRoundId: p.last_bailout_round_id,
      createdAt: p.created_at,
    }));

    const rounds: Round[] = ((roundsRes.data ?? []) as DbRound[]).map((r) => ({
      id: r.id,
      teamId: r.team_id,
      status: r.status,
      actualScore: r.actual_score,
      openedAt: r.opened_at,
      settledAt: r.settled_at,
      trackBonusAwarded: r.track_bonus_awarded,
    }));

    const bets: Bet[] = ((betsRes.data ?? []) as DbBet[]).map((b) => ({
      id: b.id,
      roundId: b.round_id,
      playerId: b.player_id,
      predictedScore: b.predicted_score,
      wager: b.wager,
      payout: b.payout,
      tier: b.tier,
      createdAt: b.created_at,
    }));

    const activeRound =
      [...rounds].reverse().find((r) => r.status !== "idle") ?? null;

    return {
      teams,
      players,
      rounds,
      bets,
      activeRoundId: activeRound?.id ?? null,
    };
  }

  private scheduleRefresh(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(async () => {
      const snap = await this.getSnapshot();
      for (const l of this.listeners) l(snap);
    }, 80);
  }

  subscribe(
    listener: StoreListener,
    onCheer?: CheerListener,
    onCrowd?: CrowdListener
  ): () => void {
    this.listeners.add(listener);
    if (onCheer) this.cheerListeners.add(onCheer);
    if (onCrowd) this.crowdListeners.add(onCrowd);

    this.getSnapshot().then(listener);

    if (!this.channel) {
      this.channel = this.client
        .channel("hamsterhub-realtime")
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "teams" },
          () => this.scheduleRefresh()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "players" },
          () => this.scheduleRefresh()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "rounds" },
          () => this.scheduleRefresh()
        )
        .on(
          "postgres_changes",
          { event: "*", schema: "public", table: "bets" },
          () => this.scheduleRefresh()
        )
        .on("broadcast", { event: "cheer" }, ({ payload }) => {
          const cheer = payload as CheerEvent;
          for (const cl of this.cheerListeners) cl(cheer);
        })
        .on("broadcast", { event: "crowd" }, ({ payload }) => {
          const crowd = payload as CrowdState;
          for (const cr of this.crowdListeners) cr(crowd);
        })
        .subscribe();
    }

    return () => {
      this.listeners.delete(listener);
      if (onCheer) this.cheerListeners.delete(onCheer);
      if (onCrowd) this.crowdListeners.delete(onCrowd);
      if (this.listeners.size === 0 && this.channel) {
        this.client.removeChannel(this.channel);
        this.channel = null;
      }
    };
  }

  async joinPlayer(nickname: string, trackId: TrackId): Promise<string> {
    const clean = nickname.trim().slice(0, 24);
    if (!clean) throw new Error("กรุณาใส่ชื่อเล่นก่อนเข้าเล่น");
    const id = uid("ply");
    const { error } = await this.client.from("players").insert({
      id,
      nickname: clean,
      track_id: trackId,
      avatar_index: Math.floor(Math.random() * 8) + 1,
      coins: INITIAL_COINS,
      streak: 0,
      best_streak: 0,
    });
    if (error) throw new Error(error.message);
    this.scheduleRefresh();
    return id;
  }

  async placeBet(
    roundId: string,
    playerId: string,
    predictedScore: number,
    wager: number
  ): Promise<void> {
    const { data: player } = await this.client
      .from("players")
      .select("coins")
      .eq("id", playerId)
      .single();
    if (!player) throw new Error("ไม่พบข้อมูลผู้เล่น");

    const safeWager = Math.floor(wager);
    if (safeWager <= 0 || safeWager > player.coins) {
      throw new Error("จำนวน Coin ไม่ถูกต้อง");
    }

    const { error: betErr } = await this.client.from("bets").insert({
      id: uid("bet"),
      round_id: roundId,
      player_id: playerId,
      predicted_score: Math.max(1, Math.min(100, Math.round(predictedScore))),
      wager: safeWager,
    });
    if (betErr) throw new Error("คุณแทงรอบนี้ไปแล้วหรือรอบปิดอยู่");

    await this.client
      .from("players")
      .update({ coins: player.coins - safeWager })
      .eq("id", playerId);

    this.scheduleRefresh();
  }

  async claimBailout(
    playerId: string,
    roundId: string | null
  ): Promise<{ coins: number; caption: string }> {
    const { data: player } = await this.client
      .from("players")
      .select("coins, last_bailout_round_id")
      .eq("id", playerId)
      .single();
    if (!player) throw new Error("ไม่พบข้อมูลผู้เล่น");
    if (player.coins > 0) throw new Error("Coin ยังไม่หมด!");

    const guardKey = roundId ?? "free";
    if (player.last_bailout_round_id === guardKey) {
      throw new Error("รอบนี้ขอค่าขนมไปแล้ว รอรอบหน้านะ!");
    }

    const reward = rollBailoutReward();
    await this.client
      .from("players")
      .update({
        coins: reward.coins,
        last_bailout_round_id: guardKey,
      })
      .eq("id", playerId);

    this.scheduleRefresh();
    return reward;
  }

  async sendCheer(
    trackId: TrackId,
    nickname: string,
    kind: CheerKind
  ): Promise<void> {
    const cheer: CheerEvent = {
      id: uid("chr"),
      trackId,
      nickname,
      kind,
      timestamp: Date.now(),
    };
    for (const cl of this.cheerListeners) cl(cheer);
    await this.channel?.send({
      type: "broadcast",
      event: "cheer",
      payload: cheer,
    });
  }

  broadcastCrowdMove(state: CrowdState): void {
    for (const cr of this.crowdListeners) cr(state);
    this.channel?.send({
      type: "broadcast",
      event: "crowd",
      payload: state,
    });
  }

  async addTeam(name: string, trackId: TrackId): Promise<void> {
    const clean = name.trim();
    if (!clean) return;
    const { count } = await this.client
      .from("teams")
      .select("*", { count: "exact", head: true });
    await this.client.from("teams").insert({
      id: uid("tm"),
      name: clean,
      track_id: trackId,
      order_index: count ?? 0,
    });
    this.scheduleRefresh();
  }

  async bulkAddTeams(
    entries: Array<{ name: string; trackId: TrackId }>
  ): Promise<void> {
    const { count } = await this.client
      .from("teams")
      .select("*", { count: "exact", head: true });
    let idx = count ?? 0;
    const rows = entries
      .filter((e) => e.name.trim().length > 0)
      .map((e) => ({
        id: uid("tm"),
        name: e.name.trim(),
        track_id: e.trackId,
        order_index: idx++,
      }));
    if (rows.length > 0) {
      await this.client.from("teams").insert(rows);
      this.scheduleRefresh();
    }
  }

  async loadSampleTeams(): Promise<void> {
    await this.bulkAddTeams(SAMPLE_TEAMS);
  }

  async openRound(teamId: string): Promise<void> {
    await this.client
      .from("rounds")
      .update({ status: "idle" })
      .in("status", ["open", "locked"]);

    await this.client.from("rounds").insert({
      id: uid("rnd"),
      team_id: teamId,
      status: "open",
    });
    this.scheduleRefresh();
  }

  async lockRound(roundId: string): Promise<void> {
    await this.client
      .from("rounds")
      .update({ status: "locked" })
      .eq("id", roundId);
    this.scheduleRefresh();
  }

  async revealAndSettleRound(
    roundId: string,
    judgeScore: number
  ): Promise<void> {
    const safeScore = Math.max(1, Math.min(100, Math.round(judgeScore)));
    await this.client
      .from("rounds")
      .update({ status: "revealing", actual_score: safeScore })
      .eq("id", roundId);
    this.scheduleRefresh();

    setTimeout(async () => {
      const snap = await this.getSnapshot();
      const round = snap.rounds.find((r) => r.id === roundId);
      if (!round || round.status === "settled") return;

      const team = snap.teams.find((t) => t.id === round.teamId);
      if (team) {
        await this.client
          .from("teams")
          .update({ judge_score: safeScore })
          .eq("id", team.id);
      }

      const roundBets = snap.bets.filter((b) => b.roundId === roundId);
      for (const bet of roundBets) {
        const player = snap.players.find((p) => p.id === bet.playerId);
        if (!player) continue;
        const evalRes = evaluateBet(
          bet.predictedScore,
          safeScore,
          bet.wager,
          player.streak
        );
        await this.client
          .from("bets")
          .update({ tier: evalRes.tier, payout: evalRes.payout })
          .eq("id", bet.id);

        await this.client
          .from("players")
          .update({
            coins: player.coins + evalRes.payout,
            streak: evalRes.nextStreak,
            best_streak: Math.max(player.bestStreak, evalRes.nextStreak),
          })
          .eq("id", player.id);
      }

      const grantBonus = calculateTrackBonusEligibility(roundBets, safeScore);
      if (grantBonus && team) {
        const trackPlayers = snap.players.filter((p) => p.trackId === team.trackId);
        for (const tp of trackPlayers) {
          await this.client
            .from("players")
            .update({ coins: tp.coins + TRACK_BONUS_COINS })
            .eq("id", tp.id);
        }
      }

      await this.client
        .from("rounds")
        .update({
          status: "settled",
          settled_at: new Date().toISOString(),
          track_bonus_awarded: grantBonus,
        })
        .eq("id", roundId);

      this.scheduleRefresh();
    }, 2500);
  }

  async resetEvent(): Promise<void> {
    await this.client.from("bets").delete().neq("id", "");
    await this.client.from("rounds").delete().neq("id", "");
    await this.client.from("players").delete().neq("id", "");
    await this.client.from("teams").delete().neq("id", "");
    this.scheduleRefresh();
  }
}
