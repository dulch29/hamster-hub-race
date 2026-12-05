"use client";

import { validateDelta } from "@/lib/adjustments";
import { AdjustTarget, CoinAdjustment, TicketAdjustment, TeamTicketOverride } from "@/types/game";

import { createClient, RealtimeChannel, SupabaseClient } from "@supabase/supabase-js";
import {
  INITIAL_COINS,
  rollBailoutReward,
} from "@/lib/game-engine";
import {
  Bet,
  CheerEvent,
  CheerKind,
  CountdownEvent,
  CrowdState,
  GameSnapshot,
  Player,
  Round,
  Team,
  TrackId,
} from "@/types/game";
import {
  CheerListener,
  CountdownListener,
  CrowdListener,
  GameStore,
  SAMPLE_TEAMS,
  StoreListener,
  uid,
} from "./types";

interface DbTeam {
  coins: number;
  ticket_override: TeamTicketOverride | null;
  id: string;
  name: string;
  track_id: TrackId;
  judge_score: number | null;
  order_index: number;
}

interface DbPlayer {
  tickets: number;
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
  set_number?: number;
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
  async setTrackEnabled(trackId: TrackId, enabled: boolean): Promise<void> {
    await this.adminRequest({ action: "track_enabled", trackId, enabled });
    this.scheduleRefresh();
  }
  async resetTeamQueue(): Promise<void> {
    await this.adminRequest({ action: "reset_team_queue" });
    for (const timer of this.settleTimers) clearTimeout(timer);
    this.settleTimers.clear();
    this.scheduleRefresh();
  }
  async updateJudgeScore(teamId: string, score: number): Promise<void> {
    await this.adminRequest({ action: "judge_score", teamId, score });
    this.scheduleRefresh();
  }
  async deleteQueuedSet(teamIds: string[]): Promise<void> {
    await this.adminRequest({ action: "delete_queued_set", teamIds });
    this.scheduleRefresh();
  }
  private async adminRequest<T>(body?: object): Promise<T> {
    const response = await fetch("/api/admin/adjustments", body ? {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    } : { cache: "no-store" });
    const result = await response.json();
    if (!response.ok) throw new Error(result.error ?? "Admin request failed");
    return result as T;
  }

  async getAdminAdjustments() {
    return this.adminRequest<{ coinAdjustments: CoinAdjustment[]; ticketAdjustments: TicketAdjustment[] }>();
  }

  async adjustCoins(target: AdjustTarget, delta: number, reason?: string): Promise<{ applied: number }> {
    validateDelta(delta);
    const result = await this.adminRequest<{ applied: number }>({ action: "coins", target, delta, reason });
    this.scheduleRefresh();
    return result;
  }

  async adjustPlayerTickets(playerId: string, delta: number): Promise<{ tickets: number }> {
    validateDelta(delta);
    const result = await this.adminRequest<{ tickets: number }>({ action: "tickets", playerId, delta });
    this.scheduleRefresh();
    return result;
  }

  async setTeamTicketOverride(teamId: string, override: TeamTicketOverride | null): Promise<void> {
    await this.adminRequest({ action: "override", teamId, override });
    this.scheduleRefresh();
  }
  readonly mode = "supabase" as const;
  private client: SupabaseClient;
  private listeners = new Set<StoreListener>();
  private cheerListeners = new Set<CheerListener>();
  private crowdListeners = new Set<CrowdListener>();
  private countdownListeners = new Set<CountdownListener>();
  private channel: RealtimeChannel | null = null;
  private debounceTimer: ReturnType<typeof setTimeout> | null = null;
  private settleTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(url: string, anonKey: string) {
    this.client = createClient(url, anonKey);
  }

  async getSnapshot(): Promise<GameSnapshot> {
    const [teamsRes, playersRes, roundsRes, betsRes, tracksRes] = await Promise.all([
      this.client.from("teams").select("*").order("order_index", { ascending: true }),
      this.client.from("players").select("*").order("coins", { ascending: false }),
      this.client.from("rounds").select("*").order("opened_at", { ascending: true }),
      this.client.from("bets").select("*"),
      this.client.from("track_settings").select("track_id,enabled"),
    ]);

    const teams: Team[] = ((teamsRes.data ?? []) as DbTeam[]).map((t) => ({
      id: t.id,
      name: t.name,
      trackId: t.track_id,
      judgeScore: t.judge_score,
      orderIndex: t.order_index,
      coins: t.coins ?? 0,
      ticketOverride: t.ticket_override ?? null,
    }));

    const players: Player[] = ((playersRes.data ?? []) as DbPlayer[]).map((p) => ({
      id: p.id,
      nickname: p.nickname,
      trackId: p.track_id,
      avatarIndex: p.avatar_index ?? 1,
      coins: p.coins,
      tickets: p.tickets ?? 0,
      streak: p.streak,
      bestStreak: p.best_streak,
      lastBailoutRoundId: p.last_bailout_round_id,
      createdAt: p.created_at,
    }));

    const rounds: Round[] = ((roundsRes.data ?? []) as DbRound[]).map((r) => ({
      id: r.id,
      teamId: r.team_id,
      setNumber: r.set_number ?? 1,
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
      coinAdjustments: [],
      ticketAdjustments: [],
      disabledTrackIds: ((tracksRes.data ?? []) as { track_id: TrackId; enabled: boolean }[]).filter((track) => track.enabled === false).map((track) => track.track_id),
    };
  }

  private scheduleRefresh(): void {
    if (this.debounceTimer) clearTimeout(this.debounceTimer);
    this.debounceTimer = setTimeout(async () => {
      this.debounceTimer = null;
      if (this.listeners.size === 0) return;
      try {
        const snap = await this.getSnapshot();
        for (const l of this.listeners) l(snap);
      } catch {
        // Ignore transient snapshot fetch errors on scheduled refresh
      }
    }, 700);
  }

  subscribe(
    listener: StoreListener,
    onCheer?: CheerListener,
    onCrowd?: CrowdListener,
    onCountdown?: CountdownListener
  ): () => void {
    this.listeners.add(listener);
    if (onCheer) this.cheerListeners.add(onCheer);
    if (onCrowd) this.crowdListeners.add(onCrowd);
    if (onCountdown) this.countdownListeners.add(onCountdown);

    this.getSnapshot()
      .then((snap) => {
        if (this.listeners.has(listener)) {
          listener(snap);
        }
      })
      .catch(() => {});

    if (!this.channel) {
      this.channel = this.client
        .channel("hamsterhub-realtime")
        .on("postgres_changes", { event: "*", schema: "public", table: "track_settings" }, () => this.scheduleRefresh())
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
        .on("broadcast", { event: "countdown" }, ({ payload }) => {
          const countdown = payload as CountdownEvent;
          for (const cd of this.countdownListeners) cd(countdown);
        })
        .subscribe();
    }

    return () => {
      this.listeners.delete(listener);
      if (onCheer) this.cheerListeners.delete(onCheer);
      if (onCrowd) this.crowdListeners.delete(onCrowd);
      if (onCountdown) this.countdownListeners.delete(onCountdown);
      if (this.listeners.size === 0) {
        if (this.debounceTimer) {
          clearTimeout(this.debounceTimer);
          this.debounceTimer = null;
        }
        if (this.channel) {
          this.client.removeChannel(this.channel);
          this.channel = null;
        }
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

  async updateNickname(playerId: string, nickname: string): Promise<void> {
    const clean = nickname.trim().slice(0, 24);
    if (!clean) throw new Error("กรุณาใส่ชื่อเล่น");
    const { error } = await this.client
      .from("players")
      .update({ nickname: clean })
      .eq("id", playerId);
    if (error) throw new Error(error.message);
    this.scheduleRefresh();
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

  broadcastLockCountdown(roundId: string, seconds: number): void {
    const countdown: CountdownEvent = {
      roundId,
      endsAt: Date.now() + seconds * 1000,
    };
    for (const cd of this.countdownListeners) cd(countdown);
    this.channel?.send({
      type: "broadcast",
      event: "countdown",
      payload: countdown,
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
    await this.openSet([teamId], 1);
  }

  async openSet(teamIds: string[], setNumber: number): Promise<void> {
    if (teamIds.length === 0) return;
    await this.client
      .from("rounds")
      .update({ status: "idle" })
      .in("status", ["open", "locked"]);

    const rows = teamIds.map((teamId) => ({
      id: uid("rnd"),
      team_id: teamId,
      set_number: setNumber,
      status: "open",
    }));
    await this.client.from("rounds").insert(rows);
    this.scheduleRefresh();
  }

  async lockRound(roundId: string): Promise<void> {
    await this.lockSet([roundId]);
  }

  async lockSet(roundIds: string[]): Promise<void> {
    if (roundIds.length === 0) return;
    await this.client
      .from("rounds")
      .update({ status: "locked" })
      .in("id", roundIds);
    this.scheduleRefresh();
  }

  async revealAndSettleRound(
    roundId: string,
    judgeScore: number
  ): Promise<void> {
    await this.revealAndSettleSet([{ roundId, judgeScore }]);
  }

  async revealAndSettleSet(
    entries: Array<{ roundId: string; judgeScore: number }>
  ): Promise<void> {
    if (entries.length === 0) return;
    await Promise.all(
      entries.map(({ roundId, judgeScore }) => {
        const safeScore = Math.max(1, Math.min(100, Math.round(judgeScore)));
        return this.client
          .from("rounds")
          .update({ status: "revealing", actual_score: safeScore })
          .eq("id", roundId);
      })
    );
    this.scheduleRefresh();

    const timer = setTimeout(async () => {
      this.settleTimers.delete(timer);
      try {
        await Promise.all(
          entries.map(({ roundId, judgeScore }) => {
            const safeScore = Math.max(1, Math.min(100, Math.round(judgeScore)));
            return this.client.rpc("settle_round", {
              p_round_id: roundId,
              p_judge_score: safeScore,
            });
          })
        );
        this.scheduleRefresh();
      } catch {
        // Ignore transient settlement errors if event was reset
      }
    }, 2500);
    this.settleTimers.add(timer);
  }

  async resetEvent(): Promise<void> {
    for (const timer of this.settleTimers) {
      clearTimeout(timer);
    }
    this.settleTimers.clear();
    if (this.debounceTimer) {
      clearTimeout(this.debounceTimer);
      this.debounceTimer = null;
    }
    await this.client.from("bets").delete().neq("id", "");
    await this.client.from("rounds").delete().neq("id", "");
    await this.client.from("players").delete().neq("id", "");
    await this.client.from("teams").delete().neq("id", "");
    this.scheduleRefresh();
  }
}
