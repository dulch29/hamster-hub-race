import {
  Bet,
  BetTier,
  Player,
  RankedTeam,
  Round,
  Team,
  TRACKS,
  TRACK_MAP,
  TrackId,
  TrackRacePosition,
} from "@/types/game";

export const INITIAL_COINS = 100;
export const TRACK_BONUS_COINS = 15;
export const MAX_SEGMENTS = 10;

export interface BetEvaluation {
  diff: number;
  tier: BetTier;
  multiplier: number;
  payout: number;
  nextStreak: number;
}

/**
 * Evaluates a player's 1-100 score prediction against the judge score.
 * - diff === 0: Jackpot (5x up to 8x with hot streak)
 * - diff === 1: 60% returned, streak +1
 * - diff === 2: 25% returned, streak preserved
 * - diff > 2: 0 returned (round wager lost), streak reset to 0
 */
export function evaluateBet(
  predictedScore: number,
  actualScore: number,
  wager: number,
  currentStreak: number
): BetEvaluation {
  const safeWager = Math.max(0, Math.floor(wager));
  const safeStreak = Math.max(0, Math.floor(currentStreak));
  const diff = Math.abs(Math.round(predictedScore) - Math.round(actualScore));

  if (diff === 0) {
    const multiplier = Math.min(8, 5 + safeStreak);
    return {
      diff,
      tier: "jackpot",
      multiplier,
      payout: safeWager * multiplier,
      nextStreak: safeStreak + 1,
    };
  }

  if (diff === 1) {
    return {
      diff,
      tier: "near",
      multiplier: 0.6,
      payout: Math.ceil(safeWager * 0.6),
      nextStreak: safeStreak + 1,
    };
  }

  if (diff === 2) {
    return {
      diff,
      tier: "close",
      multiplier: 0.25,
      payout: Math.ceil(safeWager * 0.25),
      nextStreak: safeStreak,
    };
  }

  return {
    diff,
    tier: "miss",
    multiplier: 0,
    payout: 0,
    nextStreak: 0,
  };
}

/**
 * Determines whether everyone in the presenting team's track earns the +15 Coin Track Bonus.
 */
export function calculateTrackBonusEligibility(
  roundBets: Bet[],
  judgeScore: number
): boolean {
  if (judgeScore >= 75) return true;
  return roundBets.some((b) => {
    const diff = Math.abs(b.predictedScore - judgeScore);
    return diff <= 1;
  });
}

/**
 * Computes each track's 0..10 race segment position.
 * Normalizes betting volume by total player count ("นับเป็น 10 ระยะ แล้วหารกับจำนวนคน")
 * and blends in settled team judge scores + track bettor accuracy.
 */
export function calculateTrackPositions(
  teams: Team[],
  players: Player[],
  rounds: Round[],
  bets: Bet[]
): Record<TrackId, TrackRacePosition> {
  const totalPlayers = Math.max(1, players.length);
  const playerTrackMap = new Map<string, TrackId>();
  for (const p of players) {
    playerTrackMap.set(p.id, p.trackId);
  }

  const teamTrackMap = new Map<string, TrackId>();
  for (const t of teams) {
    teamTrackMap.set(t.id, t.trackId);
  }

  const roundTeamMap = new Map<string, string>();
  for (const r of rounds) {
    roundTeamMap.set(r.id, r.teamId);
  }

  const result = {} as Record<TrackId, TrackRacePosition>;

  for (const track of TRACKS) {
    const trackTeams = teams.filter((t) => t.trackId === track.id);
    const scoredTeams = trackTeams.filter((t) => t.judgeScore !== null);
    const avgJudgeScore =
      scoredTeams.length > 0
        ? scoredTeams.reduce((acc, t) => acc + (t.judgeScore ?? 0), 0) /
          scoredTeams.length
        : 0;

    // Bets placed on teams belonging to this track OR by players in this track
    const trackBets = bets.filter((b) => {
      const teamId = roundTeamMap.get(b.roundId);
      const teamTrack = teamId ? teamTrackMap.get(teamId) : undefined;
      return teamTrack === track.id;
    });

    const settledTrackBets = trackBets.filter((b) => b.tier !== null);
    const hitTrackBets = settledTrackBets.filter(
      (b) => b.tier === "jackpot" || b.tier === "near" || b.tier === "close"
    );

    const accuracyRate =
      settledTrackBets.length > 0
        ? hitTrackBets.length / settledTrackBets.length
        : 0;

    // Participation per player normalized to 0..1 (capped at 1.0 when avg >= 1 bet/player)
    const participationRatio = Math.min(1, trackBets.length / totalPlayers);
    // Performance ratio from judge score (0..1)
    const judgeRatio = avgJudgeScore / 100;

    // Weighted progress across 10 segments:
    // 45% normalized bet participation + 35% judge score + 20% prediction accuracy
    const rawSegment =
      (participationRatio * 0.45 + judgeRatio * 0.35 + accuracyRate * 0.2) *
      MAX_SEGMENTS;

    const segment = Number(
      Math.max(0, Math.min(MAX_SEGMENTS, rawSegment)).toFixed(2)
    );

    result[track.id] = {
      trackId: track.id,
      segment,
      betCount: trackBets.length,
      accuracyRate: Number((accuracyRate * 100).toFixed(1)),
      avgJudgeScore: Number(avgJudgeScore.toFixed(1)),
    };
  }

  return result;
}

/**
 * Ranks all teams strictly by Judge Score (descending).
 * Top 15 scored teams receive the HamVillage Free Ticket aura.
 */
export { applyCoinDelta } from "./adjustments";

export function rankOfficialTeams(teams: Team[]): RankedTeam[] {
  const scored = teams
    .filter((t) => t.judgeScore !== null)
    .sort((a, b) => {
      const scoreDiff = (b.judgeScore ?? 0) - (a.judgeScore ?? 0);
      if (scoreDiff !== 0) return scoreDiff;
      return a.orderIndex - b.orderIndex;
    });

  const unscored = teams
    .filter((t) => t.judgeScore === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const rankedScored: RankedTeam[] = scored.map((team, idx) => {
    const rank = idx + 1;
    return {
      ...team,
      rank,
      isTop15: rank <= 15,
      hasTicket: team.ticketOverride === "grant" || (team.ticketOverride !== "revoke" && rank <= 15),
      ticketSource: team.ticketOverride === "grant" ? "admin" : team.ticketOverride === "revoke" ? null : rank <= 15 ? "top15" : null,
    };
  });

  const rankedUnscored: RankedTeam[] = unscored.map((team) => ({
    ...team,
    rank: null,
    isTop15: false,
    hasTicket: team.ticketOverride === "grant",
    ticketSource: team.ticketOverride === "grant" ? "admin" : null,
  }));

  return [...rankedScored, ...rankedUnscored];
}

/**
 * Ranks players for the Fun Leaderboard ("เจ้าพ่อบ่อนแฮมสเตอร์").
 */
export function rankGamblers(players: Player[]): Player[] {
  return [...players].sort((a, b) => {
    if (b.coins !== a.coins) return b.coins - a.coins;
    if (b.bestStreak !== a.bestStreak) return b.bestStreak - a.bestStreak;
    return a.nickname.localeCompare(b.nickname);
  });
}

const BAILOUT_CAPTIONS = [
  "แม่โอนค่าขนมให้ {n} Coin เอาไปแก้มือ!",
  "เขย่าขวดเมล็ดทานตะวันหล่นมา {n} Coin!",
  "แฮมสเตอร์ขุดเจอ {n} Coin ใต้ขี้เลื่อย!",
  "พี่สตาฟฟ์ใจดีแอบยัด {n} Coin ใส่มือ!",
  "กู้เงินกองทุนแฮมเตอร์สำเร็จ รับ {n} Coin!",
];

export function rollBailoutReward(): { coins: number; caption: string } {
  const coins = Math.floor(Math.random() * 16) + 15; // 15..30
  const template =
    BAILOUT_CAPTIONS[Math.floor(Math.random() * BAILOUT_CAPTIONS.length)];
  return {
    coins,
    caption: template.replace("{n}", String(coins)),
  };
}

function escapeCsvCell(value: string): string {
  if (value.includes(",") || value.includes('"') || value.includes("\n")) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

/**
 * Generates UTF-8 BOM CSV for พี่ pat to plan HamVillage booths.
 */
export function formatPatExportCsv(teams: Team[]): string {
  const ranked = rankOfficialTeams(teams);
  const header = "Rank,Team,Track,JudgeScore,HamVillageTicket";
  const rows = ranked.map((t) => {
    const rankStr = t.rank !== null ? String(t.rank) : "-";
    const trackName = TRACK_MAP[t.trackId].name;
    const scoreStr = t.judgeScore !== null ? String(t.judgeScore) : "Pending";
    const ticketStr = t.hasTicket ? "YES" : "NO";
    return [
      rankStr,
      escapeCsvCell(t.name),
      escapeCsvCell(trackName),
      scoreStr,
      ticketStr,
    ].join(",");
  });

  return "\uFEFF" + [header, ...rows].join("\n");
}

/**
 * Generates a clean Thai summary of Top 15 teams ready to paste to พี่ pat.
 */
export function formatPatSummaryText(teams: Team[]): string {
  const recipients = rankOfficialTeams(teams).filter((team) => team.hasTicket);
  if (recipients.length === 0) {
    return "ยังไม่มีทีมที่ได้รับ HamVillage Ticket";
  }

  const lines = recipients.map(
    (t) =>
      `${t.rank === null ? "รออันดับ" : `#${t.rank}`} ${t.name} (${TRACK_MAP[t.trackId].name}) — ${t.judgeScore ?? "รอผล"} คะแนน${t.ticketSource === "admin" ? " (Admin)" : ""}`
  );

  return [
    "🏆 Hamster Hub — ทีมได้ HamVillage Ticket (Top 15 + Admin overrides)",
    "--------------------------------------------------",
    ...lines,
  ].join("\n");
}

export interface TeamSet {
  setNumber: number;
  teams: Partial<Record<TrackId, Team>>;
}

/**
 * Groups unscored teams into synchronized 4-track Sets (1 team per track per Set).
 */
export function buildTeamSets(teams: Team[]): TeamSet[] {
  const unscored = teams
    .filter((t) => t.judgeScore === null)
    .sort((a, b) => a.orderIndex - b.orderIndex);

  const byTrack: Record<TrackId, Team[]> = {
    unity_3d: [],
    unity_2d: [],
    webapp: [],
    roblox: [],
    portfolio: [],
  };

  for (const t of unscored) {
    byTrack[t.trackId].push(t);
  }

  const maxSets = Math.max(
    byTrack.unity_3d.length,
    byTrack.unity_2d.length,
    byTrack.webapp.length,
    byTrack.roblox.length,
    byTrack.portfolio.length
  );

  const sets: TeamSet[] = [];
  for (let i = 0; i < maxSets; i++) {
    const slot: Partial<Record<TrackId, Team>> = {};
    for (const track of TRACKS) {
      if (byTrack[track.id][i]) {
        slot[track.id] = byTrack[track.id][i];
      }
    }
    sets.push({ setNumber: i + 1, teams: slot });
  }

  return sets;
}
