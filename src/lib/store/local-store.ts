"use client";

import { applyCoinDelta } from "@/lib/adjustments";
import { AdjustTarget, TeamTicketOverride } from "@/types/game";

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
  createEmptySnapshot,
  CrowdListener,
  GameStore,
  SAMPLE_TEAMS,
  StoreListener,
  uid,
} from "./types";

const STORAGE_KEY = "hamsterhub_live_snapshot_v1";
const CHANNEL_NAME = "hamsterhub-live-v1";

type BroadcastPayload =
  | { type: "SNAPSHOT_UPDATED"; snapshot: GameSnapshot }
  | { type: "CHEER"; cheer: CheerEvent }
  | { type: "CROWD"; crowd: CrowdState }
  | { type: "COUNTDOWN"; countdown: CountdownEvent };

export class LocalGameStore implements GameStore {
  async setTrackEnabled(trackId: TrackId, enabled: boolean): Promise<void> {
    const snapshot = this.readSnapshot();
    const { TRACKS } = await import("@/types/game");
    if (!TRACKS.some((track) => track.id === trackId)) throw new Error("ไม่พบสาย");
    const disabled = new Set(snapshot.disabledTrackIds);
    if (enabled) disabled.delete(trackId);
    else {
      if (TRACKS.filter((track) => !disabled.has(track.id)).length <= 1 && !disabled.has(trackId)) throw new Error("ต้องเปิดอย่างน้อย 1 สาย");
      if (snapshot.rounds.some((round) => snapshot.teams.some((team) => team.id === round.teamId && team.trackId === trackId) && ["open", "locked", "revealing"].includes(round.status))) throw new Error("กรุณาจบรอบของสายนี้ก่อนปิด");
      disabled.add(trackId);
    }
    snapshot.disabledTrackIds = [...disabled];
    this.writeSnapshot(snapshot);
  }
  async resetTeamQueue(): Promise<void> {
    const snapshot = this.readSnapshot();
    for (const timer of this.revealTimers.values()) clearTimeout(timer);
    this.revealTimers.clear();
    snapshot.teams = [];
    snapshot.rounds = [];
    snapshot.bets = [];
    snapshot.activeRoundId = null;
    snapshot.coinAdjustments = snapshot.coinAdjustments.filter((entry) => entry.target.kind === "player");
    snapshot.ticketAdjustments = snapshot.ticketAdjustments.filter((entry) => entry.target.kind === "player");
    this.writeSnapshot(snapshot);
  }
  async updateJudgeScore(teamId: string, score: number): Promise<void> {
    if (!Number.isInteger(score) || score < 1 || score > 100) throw new Error("คะแนนต้องเป็นจำนวนเต็ม 1–100");
    const snapshot = this.readSnapshot();
    const team = snapshot.teams.find((entry) => entry.id === teamId);
    if (!team) throw new Error("ไม่พบทีม");
    if (snapshot.rounds.some((round) => round.teamId === teamId && ["open", "locked", "revealing"].includes(round.status))) throw new Error("กรุณาจบรอบของทีมก่อนแก้คะแนน Leaderboard");
    team.judgeScore = score;
    this.writeSnapshot(snapshot);
  }
  async deleteQueuedSet(teamIds: string[]): Promise<void> {
    const snapshot = this.readSnapshot();
    const ids = new Set(teamIds);
    if (!ids.size) throw new Error("ไม่พบทีมใน Set");
    if (snapshot.rounds.some((round) => ids.has(round.teamId)) || snapshot.teams.some((team) => ids.has(team.id) && team.judgeScore !== null)) {
      throw new Error("ลบได้เฉพาะ Set ที่ยังไม่เคยเริ่มแข่ง");
    }
    snapshot.teams = snapshot.teams.filter((team) => !ids.has(team.id));
    snapshot.coinAdjustments = snapshot.coinAdjustments.filter((entry) => entry.target.kind !== "team" || !ids.has(entry.target.teamId));
    snapshot.ticketAdjustments = snapshot.ticketAdjustments.filter((entry) => entry.target.kind !== "team" || !ids.has(entry.target.teamId));
    this.writeSnapshot(snapshot);
  }
  readonly mode = "local" as const;
  private listeners = new Set<StoreListener>();
  private cheerListeners = new Set<CheerListener>();
  private crowdListeners = new Set<CrowdListener>();
  private countdownListeners = new Set<CountdownListener>();
  private channel: BroadcastChannel | null = null;
  private revealTimers = new Map<string, ReturnType<typeof setTimeout>>();

  constructor() {
    if (typeof window !== "undefined" && "BroadcastChannel" in window) {
      this.channel = new BroadcastChannel(CHANNEL_NAME);
      this.channel.onmessage = (event: MessageEvent<BroadcastPayload>) => {
        const data = event.data;
        if (!data) return;
        if (data.type === "SNAPSHOT_UPDATED") {
          this.emitSnapshot(data.snapshot);
        } else if (data.type === "CHEER") {
          this.emitCheer(data.cheer);
        } else if (data.type === "CROWD") {
          this.emitCrowd(data.crowd);
        } else if (data.type === "COUNTDOWN") {
          this.emitCountdown(data.countdown);
        }
      };

      window.addEventListener("storage", (e) => {
        if (e.key === STORAGE_KEY && e.newValue) {
          try {
            const parsed = JSON.parse(e.newValue) as GameSnapshot;
            this.emitSnapshot(parsed);
          } catch {
            // ignore malformed storage
          }
        }
      });
    }
  }

  private readSnapshot(): GameSnapshot {
    if (typeof window === "undefined") return createEmptySnapshot();
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (!raw) return createEmptySnapshot();
      const snapshot = JSON.parse(raw) as GameSnapshot;
      snapshot.teams = snapshot.teams.map((team) => ({ ...team, coins: team.coins ?? 0, ticketOverride: team.ticketOverride ?? null }));
      snapshot.players = snapshot.players.map((player) => ({ ...player, tickets: player.tickets ?? 0 }));
      snapshot.coinAdjustments ??= [];
      snapshot.disabledTrackIds ??= [];
      snapshot.ticketAdjustments ??= [];
      return snapshot;
    } catch {
      return createEmptySnapshot();
    }
  }

  private writeSnapshot(snapshot: GameSnapshot): void {
    if (typeof window === "undefined") return;
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(snapshot));
    this.channel?.postMessage({ type: "SNAPSHOT_UPDATED", snapshot: this.publicSnapshot(snapshot) });
    this.emitSnapshot(snapshot);
  }

  private emitSnapshot(snapshot: GameSnapshot): void {
    for (const listener of this.listeners) {
      listener(this.publicSnapshot(snapshot));
    }
  }

  private emitCheer(cheer: CheerEvent): void {
    for (const listener of this.cheerListeners) {
      listener(cheer);
    }
  }

  private emitCrowd(crowd: CrowdState): void {
    for (const listener of this.crowdListeners) {
      listener(crowd);
    }
  }

  private emitCountdown(countdown: CountdownEvent): void {
    for (const listener of this.countdownListeners) {
      listener(countdown);
    }
  }

  async getSnapshot(): Promise<GameSnapshot> {
    return this.publicSnapshot(this.readSnapshot());
  }

  private publicSnapshot(snapshot: GameSnapshot): GameSnapshot {
    return { ...snapshot, coinAdjustments: [], ticketAdjustments: [] };
  }

  async getAdminAdjustments() {
    const { coinAdjustments, ticketAdjustments } = this.readSnapshot();
    return { coinAdjustments, ticketAdjustments };
  }

  async adjustCoins(target: AdjustTarget, delta: number, reason?: string): Promise<{ applied: number }> {
    const snapshot = this.readSnapshot();
    const entity = target.kind === "player"
      ? snapshot.players.find((player) => player.id === target.playerId)
      : snapshot.teams.find((team) => team.id === target.teamId);
    if (!entity) throw new Error("Player or team not found");
    const next = applyCoinDelta(entity.coins, delta);
    const applied = next - entity.coins;
    entity.coins = next;
    snapshot.coinAdjustments.push({ id: uid("coin"), target, delta, applied, reason: reason?.trim() || null, createdAt: new Date().toISOString() });
    this.writeSnapshot(snapshot);
    return { applied };
  }

  async adjustPlayerTickets(playerId: string, delta: number): Promise<{ tickets: number }> {
    const snapshot = this.readSnapshot();
    const player = snapshot.players.find((entry) => entry.id === playerId);
    if (!player) throw new Error("Player not found");
    const tickets = applyCoinDelta(player.tickets, delta);
    const amount = Math.abs(tickets - player.tickets);
    player.tickets = tickets;
    snapshot.ticketAdjustments.push({ id: uid("ticket"), target: { kind: "player", playerId }, action: delta > 0 ? "add" : "remove", amount, createdAt: new Date().toISOString() });
    this.writeSnapshot(snapshot);
    return { tickets };
  }

  async setTeamTicketOverride(teamId: string, override: TeamTicketOverride | null): Promise<void> {
    if (override !== null && override !== "grant" && override !== "revoke") throw new Error("Invalid override");
    const snapshot = this.readSnapshot();
    const team = snapshot.teams.find((entry) => entry.id === teamId);
    if (!team) throw new Error("Team not found");
    team.ticketOverride = override;
    snapshot.ticketAdjustments.push({ id: uid("ticket"), target: { kind: "team", teamId }, action: override ?? "clear_override", amount: 0, createdAt: new Date().toISOString() });
    this.writeSnapshot(snapshot);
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
    listener(this.publicSnapshot(this.readSnapshot()));

    return () => {
      this.listeners.delete(listener);
      if (onCheer) this.cheerListeners.delete(onCheer);
      if (onCrowd) this.crowdListeners.delete(onCrowd);
      if (onCountdown) this.countdownListeners.delete(onCountdown);
    };
  }

  async joinPlayer(nickname: string, trackId: TrackId): Promise<string> {
    if (this.readSnapshot().disabledTrackIds.includes(trackId)) throw new Error("สายนี้ปิดอยู่");
    const clean = nickname.trim().slice(0, 24);
    if (!clean) throw new Error("กรุณาใส่ชื่อเล่นก่อนเข้าเล่น");

    const snap = this.readSnapshot();
    const player: Player = {
      tickets: 0,
      id: uid("ply"),
      nickname: clean,
      trackId,
      avatarIndex: Math.floor(Math.random() * 8) + 1,
      coins: INITIAL_COINS,
      streak: 0,
      bestStreak: 0,
      lastBailoutRoundId: null,
      createdAt: new Date().toISOString(),
    };
    snap.players.push(player);
    this.writeSnapshot(snap);
    return player.id;
  }

  async updateNickname(playerId: string, nickname: string): Promise<void> {
    const clean = nickname.trim().slice(0, 24);
    if (!clean) throw new Error("กรุณาใส่ชื่อเล่น");
    const snap = this.readSnapshot();
    const player = snap.players.find((p) => p.id === playerId);
    if (!player) throw new Error("ไม่พบข้อมูลผู้เล่น");
    player.nickname = clean;
    this.writeSnapshot(snap);
  }

  async placeBet(
    roundId: string,
    playerId: string,
    predictedScore: number,
    wager: number
  ): Promise<void> {
    const snap = this.readSnapshot();
    const round = snap.rounds.find((r) => r.id === roundId);
    if (!round || round.status !== "open") {
      throw new Error("รอบนี้ปิดรับแทงแล้ว");
    }

    const player = snap.players.find((p) => p.id === playerId);
    if (!player) throw new Error("ไม่พบข้อมูลผู้เล่น");

    const existing = snap.bets.find(
      (b) => b.roundId === roundId && b.playerId === playerId
    );
    if (existing) throw new Error("คุณแทงรอบนี้ไปแล้ว");

    const safeWager = Math.floor(wager);
    if (safeWager <= 0 || safeWager > player.coins) {
      throw new Error("จำนวน Coin ไม่ถูกต้อง");
    }

    const safeScore = Math.max(1, Math.min(100, Math.round(predictedScore)));
    player.coins -= safeWager;

    const bet: Bet = {
      id: uid("bet"),
      roundId,
      playerId,
      predictedScore: safeScore,
      wager: safeWager,
      payout: null,
      tier: null,
      createdAt: new Date().toISOString(),
    };

    snap.bets.push(bet);
    this.writeSnapshot(snap);
  }

  async claimBailout(
    playerId: string,
    roundId: string | null
  ): Promise<{ coins: number; caption: string }> {
    const snap = this.readSnapshot();
    const player = snap.players.find((p) => p.id === playerId);
    if (!player) throw new Error("ไม่พบข้อมูลผู้เล่น");
    if (player.coins > 0) throw new Error("Coin ยังไม่หมด!");

    const guardKey = roundId ?? "free";
    if (player.lastBailoutRoundId === guardKey) {
      throw new Error("รอบนี้ขอค่าขนมไปแล้ว รอรอบหน้านะ!");
    }

    const reward = rollBailoutReward();
    player.coins += reward.coins;
    player.lastBailoutRoundId = guardKey;
    this.writeSnapshot(snap);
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
    this.channel?.postMessage({ type: "CHEER", cheer });
    this.emitCheer(cheer);
  }

  broadcastCrowdMove(state: CrowdState): void {
    this.channel?.postMessage({ type: "CROWD", crowd: state });
    this.emitCrowd(state);
  }

  broadcastLockCountdown(roundId: string, seconds: number): void {
    const countdown: CountdownEvent = {
      roundId,
      endsAt: Date.now() + seconds * 1000,
    };
    this.channel?.postMessage({ type: "COUNTDOWN", countdown });
    this.emitCountdown(countdown);
  }

  async addTeam(name: string, trackId: TrackId): Promise<void> {
    if (this.readSnapshot().disabledTrackIds.includes(trackId)) throw new Error("สายนี้ปิดอยู่");
    const clean = name.trim();
    if (!clean) return;
    const snap = this.readSnapshot();
    const team: Team = {
      coins: 0,
      ticketOverride: null,
      id: uid("tm"),
      name: clean,
      trackId,
      judgeScore: null,
      orderIndex: snap.teams.length,
    };
    snap.teams.push(team);
    this.writeSnapshot(snap);
  }

  async bulkAddTeams(
    entries: Array<{ name: string; trackId: TrackId }>
  ): Promise<void> {
    const snap = this.readSnapshot();
    if (entries.some((entry) => snap.disabledTrackIds.includes(entry.trackId))) throw new Error("มีทีมในสายที่ปิดอยู่");
    let idx = snap.teams.length;
    for (const entry of entries) {
      const clean = entry.name.trim();
      if (!clean) continue;
      snap.teams.push({
        coins: 0,
        ticketOverride: null,
        id: uid("tm"),
        name: clean,
        trackId: entry.trackId,
        judgeScore: null,
        orderIndex: idx++,
      });
    }
    this.writeSnapshot(snap);
  }

  async loadSampleTeams(): Promise<void> {
    await this.bulkAddTeams(SAMPLE_TEAMS);
  }

  async openRound(teamId: string): Promise<void> {
    await this.openSet([teamId], 1);
  }

  async openSet(teamIds: string[], setNumber: number): Promise<void> {
    const snap = this.readSnapshot();
    if (snap.teams.some((team) => teamIds.includes(team.id) && snap.disabledTrackIds.includes(team.trackId))) throw new Error("มีทีมในสายที่ปิดอยู่");
    const validIds = teamIds.filter((id) =>
      snap.teams.some((t) => t.id === id)
    );
    if (validIds.length === 0) throw new Error("ไม่พบทีมที่เลือก");

    for (const r of snap.rounds) {
      if (r.status === "open" || r.status === "locked") {
        r.status = "idle";
      }
    }

    const nowIso = new Date().toISOString();
    let firstId: string | null = null;
    for (const teamId of validIds) {
      const round: Round = {
        id: uid("rnd"),
        teamId,
        setNumber,
        status: "open",
        actualScore: null,
        openedAt: nowIso,
        settledAt: null,
        trackBonusAwarded: false,
      };
      if (!firstId) firstId = round.id;
      snap.rounds.push(round);
    }

    snap.activeRoundId = firstId;
    this.writeSnapshot(snap);
  }

  async lockRound(roundId: string): Promise<void> {
    await this.lockSet([roundId]);
  }

  async lockSet(roundIds: string[]): Promise<void> {
    const snap = this.readSnapshot();
    const idSet = new Set(roundIds);
    for (const round of snap.rounds) {
      if (idSet.has(round.id)) {
        round.status = "locked";
      }
    }
    this.writeSnapshot(snap);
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
    const snap = this.readSnapshot();

    for (const { roundId, judgeScore } of entries) {
      const safeScore = Math.max(1, Math.min(100, Math.round(judgeScore)));
      const round = snap.rounds.find((r) => r.id === roundId);
      if (!round) continue;
      round.status = "revealing";
      round.actualScore = safeScore;
    }
    this.writeSnapshot(snap);

    for (const { roundId, judgeScore } of entries) {
      const safeScore = Math.max(1, Math.min(100, Math.round(judgeScore)));
      const existingTimer = this.revealTimers.get(roundId);
      if (existingTimer) clearTimeout(existingTimer);

      const timer = setTimeout(() => {
        this.settleRoundNow(roundId, safeScore);
        this.revealTimers.delete(roundId);
      }, 2500);

      this.revealTimers.set(roundId, timer);
    }
  }

  private settleRoundNow(roundId: string, safeScore: number): void {
    const snap = this.readSnapshot();
    const round = snap.rounds.find((r) => r.id === roundId);
    if (!round || round.status === "settled") return;

    const team = snap.teams.find((t) => t.id === round.teamId);
    if (team) {
      team.judgeScore = safeScore;
    }

    const roundBets = snap.bets.filter((b) => b.roundId === roundId);
    for (const bet of roundBets) {
      const player = snap.players.find((p) => p.id === bet.playerId);
      if (!player) continue;

      const evalResult = evaluateBet(
        bet.predictedScore,
        safeScore,
        bet.wager,
        player.streak
      );

      bet.tier = evalResult.tier;
      bet.payout = evalResult.payout;
      player.coins += evalResult.payout;
      player.streak = evalResult.nextStreak;
      player.bestStreak = Math.max(player.bestStreak, player.streak);
    }

    // Track Bonus: +15 Coins to everyone in the presenting team's track
    const grantTrackBonus = calculateTrackBonusEligibility(roundBets, safeScore);
    if (grantTrackBonus && team) {
      for (const player of snap.players) {
        if (player.trackId === team.trackId) {
          player.coins += TRACK_BONUS_COINS;
        }
      }
      round.trackBonusAwarded = true;
    }

    round.status = "settled";
    round.settledAt = new Date().toISOString();
    this.writeSnapshot(snap);
  }

  async resetEvent(): Promise<void> {
    for (const timer of this.revealTimers.values()) {
      clearTimeout(timer);
    }
    this.revealTimers.clear();
    this.writeSnapshot(createEmptySnapshot());
  }
}
