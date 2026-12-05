import { AdjustTarget, CoinAdjustment, TicketAdjustment, TeamTicketOverride, CheerEvent, CheerKind, CountdownEvent, CrowdState, GameSnapshot, TrackId } from "@/types/game";

export type StoreListener = (snapshot: GameSnapshot) => void;
export type CheerListener = (cheer: CheerEvent) => void;
export type CrowdListener = (crowd: CrowdState) => void;
export type CountdownListener = (countdown: CountdownEvent) => void;

export interface GameStore {
  setTrackEnabled(trackId: TrackId, enabled: boolean): Promise<void>;
  resetTeamQueue(): Promise<void>;
  updateJudgeScore(teamId: string, score: number): Promise<void>;
  deleteQueuedSet(teamIds: string[]): Promise<void>;
  adjustCoins(target: AdjustTarget, delta: number, reason?: string): Promise<{ applied: number }>;
  adjustPlayerTickets(playerId: string, delta: number): Promise<{ tickets: number }>;
  setTeamTicketOverride(teamId: string, override: TeamTicketOverride | null): Promise<void>;
  getAdminAdjustments(): Promise<{ coinAdjustments: CoinAdjustment[]; ticketAdjustments: TicketAdjustment[] }>;
  readonly mode: "local" | "supabase";
  getSnapshot(): Promise<GameSnapshot>;
  subscribe(
    listener: StoreListener,
    onCheer?: CheerListener,
    onCrowd?: CrowdListener,
    onCountdown?: CountdownListener
  ): () => void;

  joinPlayer(nickname: string, trackId: TrackId): Promise<string>;
  updateNickname(playerId: string, nickname: string): Promise<void>;
  placeBet(
    roundId: string,
    playerId: string,
    predictedScore: number,
    wager: number
  ): Promise<void>;
  claimBailout(playerId: string, roundId: string | null): Promise<{ coins: number; caption: string }>;
  sendCheer(trackId: TrackId, nickname: string, kind: CheerKind): Promise<void>;
  broadcastCrowdMove(state: CrowdState): void;
  broadcastLockCountdown(roundId: string, seconds: number): void;

  // Admin actions
  addTeam(name: string, trackId: TrackId): Promise<void>;
  bulkAddTeams(entries: Array<{ name: string; trackId: TrackId }>): Promise<void>;
  loadSampleTeams(): Promise<void>;
  openRound(teamId: string): Promise<void>;
  lockRound(roundId: string): Promise<void>;
  revealAndSettleRound(roundId: string, judgeScore: number): Promise<void>;
  openSet(teamIds: string[], setNumber: number): Promise<void>;
  lockSet(roundIds: string[]): Promise<void>;
  revealAndSettleSet(
    entries: Array<{ roundId: string; judgeScore: number }>
  ): Promise<void>;
  resetEvent(): Promise<void>;
}

export const SAMPLE_TEAMS: Array<{ name: string; trackId: TrackId }> = [
  { name: "CyberHamster 3D", trackId: "unity_3d" },
  { name: "PixelPaw Quest", trackId: "unity_2d" },
  { name: "HamVillage Pay", trackId: "webapp" },
  { name: "Obby Sunflower", trackId: "roblox" },
  { name: "Dungeon Wheel 3D", trackId: "unity_3d" },
  { name: "2D Seed Dash", trackId: "unity_2d" },
  { name: "CampBuddy AI", trackId: "webapp" },
  { name: "Tycoon Hamster", trackId: "roblox" },
  { name: "VR Hamster Lab", trackId: "unity_3d" },
  { name: "Retro Rodent", trackId: "unity_2d" },
  { name: "QueueMaster Web", trackId: "webapp" },
  { name: "Blox Arena", trackId: "roblox" },
  { name: "MechaFur 3D", trackId: "unity_3d" },
  { name: "CheekPouch RPG", trackId: "unity_2d" },
  { name: "NoteHub Live", trackId: "webapp" },
  { name: "Escape The Cage", trackId: "roblox" },
  { name: "ShaderFur 3D", trackId: "unity_3d" },
  { name: "TinyTracker", trackId: "webapp" },
];

export function createEmptySnapshot(): GameSnapshot {
  return {
    disabledTrackIds: [],
    coinAdjustments: [],
    ticketAdjustments: [],
    teams: [],
    players: [],
    rounds: [],
    bets: [],
    activeRoundId: null,
  };
}

export function uid(prefix: string): string {
  if (typeof crypto !== "undefined" && crypto.randomUUID) {
    return `${prefix}_${crypto.randomUUID().slice(0, 8)}`;
  }
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}
