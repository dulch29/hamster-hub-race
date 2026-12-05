export type TrackId = "unity_3d" | "unity_2d" | "webapp" | "roblox" | "portfolio";

export interface TrackMeta {
  id: TrackId;
  name: string;
  breed: string;
  sprite: string;
  spriteBase: string;
  logo: string;
  accent: string;
  code: string;
}

export const TRACKS: TrackMeta[] = [
  {
    id: "unity_3d",
    name: "Unity 3D",
    breed: "Syrian",
    sprite: "/sprites/hamsters/syrian.png",
    spriteBase: "/sprites/hamsters/syrian",
    logo: "/sprites/tracks/unity_3d.png?v=3",
    accent: "#7C3AED",
    code: "U3D",
  },
  {
    id: "unity_2d",
    name: "Unity 2D",
    breed: "Roborovski",
    sprite: "/sprites/hamsters/roborovski.png",
    spriteBase: "/sprites/hamsters/roborovski",
    logo: "/sprites/tracks/unity_2d.png?v=3",
    accent: "#16A34A",
    code: "U2D",
  },
  {
    id: "webapp",
    name: "WebApp",
    breed: "Winter White",
    sprite: "/sprites/hamsters/winter_white.png",
    spriteBase: "/sprites/hamsters/winter_white",
    logo: "/sprites/tracks/webapp.png?v=3",
    accent: "#2563EB",
    code: "WEB",
  },
  {
    id: "roblox",
    name: "Roblox",
    breed: "Campbell",
    sprite: "/sprites/hamsters/campbell.png",
    spriteBase: "/sprites/hamsters/campbell",
    logo: "/sprites/tracks/roblox.png?v=3",
    accent: "#EF4444",
    code: "RBLX",
  },
];

TRACKS.push({
  id: "portfolio",
  name: "Portfolio ส่วนตัว",
  breed: "Syrian",
  sprite: "/sprites/hamsters/syrian.png",
  spriteBase: "/sprites/hamsters/syrian",
  logo: "/sprites/tracks/portfolio.png",
  accent: "#00A4AD",
  code: "PORT",
});

export const TRACK_MAP: Record<TrackId, TrackMeta> = {
  unity_3d: TRACKS[0],
  unity_2d: TRACKS[1],
  webapp: TRACKS[2],
  roblox: TRACKS[3],
  portfolio: TRACKS[4],
};

export interface Team {
  coins: number;
  ticketOverride: TeamTicketOverride | null;
  id: string;
  name: string;
  trackId: TrackId;
  judgeScore: number | null;
  orderIndex: number;
}

export interface Player {
  tickets: number;
  id: string;
  nickname: string;
  trackId: TrackId;
  avatarIndex: number;
  coins: number;
  streak: number;
  bestStreak: number;
  lastBailoutRoundId: string | null;
  createdAt: string;
}

export interface CrowdState {
  playerId: string;
  nickname: string;
  trackId: TrackId;
  avatarIndex: number;
  x: number; // 4..96 percentage
  y: number; // 18..84 percentage
  jumping: boolean;
  facing: "left" | "right";
  updatedAt: number;
}

export type RoundStatus = "idle" | "open" | "locked" | "revealing" | "settled";

export interface Round {
  id: string;
  teamId: string;
  setNumber: number;
  status: RoundStatus;
  actualScore: number | null;
  openedAt: string;
  settledAt: string | null;
  trackBonusAwarded: boolean;
}

export type BetTier = "jackpot" | "near" | "close" | "miss";

export interface Bet {
  id: string;
  roundId: string;
  playerId: string;
  predictedScore: number;
  wager: number;
  payout: number | null;
  tier: BetTier | null;
  createdAt: string;
}

export type CheerKind = "seed" | "fire" | "clap";

export interface CheerEvent {
  id: string;
  trackId: TrackId;
  nickname: string;
  kind: CheerKind;
  timestamp: number;
}

export interface CountdownEvent {
  roundId: string;
  endsAt: number;
}

export interface GameSnapshot {
  disabledTrackIds: TrackId[];
  coinAdjustments: CoinAdjustment[];
  ticketAdjustments: TicketAdjustment[];
  teams: Team[];
  players: Player[];
  rounds: Round[];
  bets: Bet[];
  activeRoundId: string | null;
}

export interface TrackRacePosition {
  trackId: TrackId;
  segment: number;
  betCount: number;
  accuracyRate: number;
  avgJudgeScore: number;
}

export interface RankedTeam extends Team {
  hasTicket: boolean;
  ticketSource: "top15" | "admin" | null;
  rank: number | null;
  isTop15: boolean;
}

export type TeamTicketOverride = "grant" | "revoke";
export type AdjustTarget = { kind: "player"; playerId: string } | { kind: "team"; teamId: string };
export interface CoinAdjustment {
  id: string;
  target: AdjustTarget;
  delta: number;
  applied: number;
  reason: string | null;
  createdAt: string;
}
export interface TicketAdjustment {
  id: string;
  target: AdjustTarget;
  action: "add" | "remove" | "grant" | "revoke" | "clear_override";
  amount: number;
  createdAt: string;
}
