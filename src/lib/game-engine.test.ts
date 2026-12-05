import { describe, expect, it } from "vitest";
import {
  buildTeamSets,
  calculateTrackBonusEligibility,
  calculateTrackPositions,
  evaluateBet,
  formatPatExportCsv,
  formatPatSummaryText,
  rankGamblers,
  rankOfficialTeams,
  rollBailoutReward,
} from "./game-engine";
import { Bet, Player, Round, Team } from "@/types/game";

describe("evaluateBet", () => {
  it("awards 5x Jackpot on exact match with 0 streak and increments streak", () => {
    const res = evaluateBet(85, 85, 20, 0);
    expect(res).toEqual({
      diff: 0,
      tier: "jackpot",
      multiplier: 5,
      payout: 100,
      nextStreak: 1,
    });
  });

  it("caps Jackpot multiplier at 8x even with high streak", () => {
    const res = evaluateBet(90, 90, 10, 6);
    expect(res.tier).toBe("jackpot");
    expect(res.multiplier).toBe(8);
    expect(res.payout).toBe(80);
    expect(res.nextStreak).toBe(7);
  });

  it("returns 60% and increments streak when off by 1 point", () => {
    const res = evaluateBet(80, 81, 25, 2);
    expect(res).toEqual({
      diff: 1,
      tier: "near",
      multiplier: 0.6,
      payout: 15,
      nextStreak: 3,
    });
  });

  it("returns 25% and preserves streak when off by 2 points", () => {
    const res = evaluateBet(78, 80, 20, 4);
    expect(res).toEqual({
      diff: 2,
      tier: "close",
      multiplier: 0.25,
      payout: 5,
      nextStreak: 4,
    });
  });

  it("loses wager and resets streak when off by more than 2 points", () => {
    const res = evaluateBet(70, 73, 50, 5);
    expect(res).toEqual({
      diff: 3,
      tier: "miss",
      multiplier: 0,
      payout: 0,
      nextStreak: 0,
    });
  });
});

describe("calculateTrackBonusEligibility", () => {
  it("grants bonus when judge score >= 75", () => {
    expect(calculateTrackBonusEligibility([], 75)).toBe(true);
  });

  it("grants bonus when judge score < 75 but a bettor was within 1 point", () => {
    const bets: Bet[] = [
      {
        id: "b1",
        roundId: "r1",
        playerId: "p1",
        predictedScore: 69,
        wager: 10,
        payout: null,
        tier: null,
        createdAt: "",
      },
    ];
    expect(calculateTrackBonusEligibility(bets, 70)).toBe(true);
  });

  it("denies bonus when judge score < 75 and all bets missed by > 1", () => {
    const bets: Bet[] = [
      {
        id: "b1",
        roundId: "r1",
        playerId: "p1",
        predictedScore: 50,
        wager: 10,
        payout: null,
        tier: null,
        createdAt: "",
      },
    ];
    expect(calculateTrackBonusEligibility(bets, 60)).toBe(false);
  });
});

describe("calculateTrackPositions", () => {
  it("handles 0 players safely without NaN and clamps to 0..10", () => {
    const pos = calculateTrackPositions([], [], [], []);
    expect(pos.unity_3d.segment).toBe(0);
    expect(pos.unity_2d.segment).toBe(0);
    expect(pos.webapp.segment).toBe(0);
    expect(pos.roblox.segment).toBe(0);
  });

  it("advances track with higher participation and judge score", () => {
    const teams: Team[] = [
      { id: "t1", name: "Alpha", trackId: "unity_3d", judgeScore: 90, coins: 0, ticketOverride: null, orderIndex: 0 },
      { id: "t2", name: "Beta", trackId: "roblox", judgeScore: 50, coins: 0, ticketOverride: null, orderIndex: 1 },
    ];
    const players: Player[] = [
      { id: "p1", nickname: "A", trackId: "unity_3d", tickets: 0, avatarIndex: 1, coins: 100, streak: 0, bestStreak: 0, lastBailoutRoundId: null, createdAt: "" },
      { id: "p2", nickname: "B", trackId: "roblox", tickets: 0, avatarIndex: 2, coins: 100, streak: 0, bestStreak: 0, lastBailoutRoundId: null, createdAt: "" },
    ];
    const rounds: Round[] = [
      { id: "r1", teamId: "t1", setNumber: 1, status: "settled", actualScore: 90, openedAt: "", settledAt: "", trackBonusAwarded: true },
    ];
    const bets: Bet[] = [
      { id: "b1", roundId: "r1", playerId: "p1", predictedScore: 90, wager: 20, payout: 100, tier: "jackpot", createdAt: "" },
      { id: "b2", roundId: "r1", playerId: "p2", predictedScore: 90, wager: 20, payout: 100, tier: "jackpot", createdAt: "" },
    ];

    const pos = calculateTrackPositions(teams, players, rounds, bets);
    expect(pos.unity_3d.segment).toBeGreaterThan(pos.roblox.segment);
    expect(pos.unity_3d.segment).toBeLessThanOrEqual(10);
  });
});

describe("rankOfficialTeams & Pat Export", () => {
  it("ranks strictly by judgeScore DESC and marks only Top 15 as isTop15", () => {
    const teams: Team[] = Array.from({ length: 17 }, (_, i) => ({
      id: `t-${i}`,
      name: `Team ${i + 1}`,
      trackId: "webapp",
      judgeScore: 60 + i,
      coins: 0, ticketOverride: null, orderIndex: i,
    }));

    const ranked = rankOfficialTeams(teams);
    expect(ranked[0].judgeScore).toBe(76);
    expect(ranked[0].rank).toBe(1);
    expect(ranked[0].isTop15).toBe(true);
    expect(ranked[14].rank).toBe(15);
    expect(ranked[14].isTop15).toBe(true);
    expect(ranked[15].rank).toBe(16);
    expect(ranked[15].isTop15).toBe(false);
  });

  it("formats CSV with UTF-8 BOM and proper escaping", () => {
    const teams: Team[] = [
      { id: "t1", name: 'Hamster, "Pro"', trackId: "unity_3d", judgeScore: 92, coins: 0, ticketOverride: null, orderIndex: 0 },
    ];
    const csv = formatPatExportCsv(teams);
    expect(csv.startsWith("\uFEFFRank,Team,Track,JudgeScore,HamVillageTicket")).toBe(true);
    expect(csv).toContain('1,"Hamster, ""Pro""",Unity 3D,92,YES');
  });

  it("formats Top 15 summary text", () => {
    const teams: Team[] = [
      { id: "t1", name: "PixelPaw", trackId: "unity_2d", judgeScore: 88, coins: 0, ticketOverride: null, orderIndex: 0 },
    ];
    const txt = formatPatSummaryText(teams);
    expect(txt).toContain("#1 PixelPaw (Unity 2D) — 88 คะแนน");
  });
});

describe("rankGamblers & rollBailoutReward", () => {
  it("sorts gamblers by coins DESC then bestStreak DESC", () => {
    const players: Player[] = [
      { id: "1", nickname: "Bob", trackId: "roblox", tickets: 0, avatarIndex: 1, coins: 100, streak: 0, bestStreak: 1, lastBailoutRoundId: null, createdAt: "" },
      { id: "2", nickname: "Alice", trackId: "webapp", tickets: 0, avatarIndex: 2, coins: 100, streak: 0, bestStreak: 3, lastBailoutRoundId: null, createdAt: "" },
      { id: "3", nickname: "Zed", trackId: "unity_3d", tickets: 0, avatarIndex: 3, coins: 250, streak: 2, bestStreak: 2, lastBailoutRoundId: null, createdAt: "" },
    ];
    const ranked = rankGamblers(players);
    expect(ranked.map((p) => p.nickname)).toEqual(["Zed", "Alice", "Bob"]);
  });

  it("rolls bailout coins between 15 and 30", () => {
    for (let i = 0; i < 20; i++) {
      const reward = rollBailoutReward();
      expect(reward.coins).toBeGreaterThanOrEqual(15);
      expect(reward.coins).toBeLessThanOrEqual(30);
      expect(reward.caption.length).toBeGreaterThan(0);
    }
  });
});

describe("buildTeamSets", () => {
  it("groups unscored teams into 4-track sets and skips scored teams", () => {
    const teams: Team[] = [
      { id: "1", name: "Scored", trackId: "unity_3d", judgeScore: 88, coins: 0, ticketOverride: null, orderIndex: 0 },
      { id: "2", name: "U3D-1", trackId: "unity_3d", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 1 },
      { id: "3", name: "U2D-1", trackId: "unity_2d", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 2 },
      { id: "4", name: "WEB-1", trackId: "webapp", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 3 },
      { id: "5", name: "RBLX-1", trackId: "roblox", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 4 },
      { id: "6", name: "U3D-2", trackId: "unity_3d", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 5 },
    ];
    const sets = buildTeamSets(teams);
    expect(sets).toHaveLength(2);
    expect(sets[0].setNumber).toBe(1);
    expect(sets[0].teams.unity_3d?.name).toBe("U3D-1");
    expect(sets[0].teams.unity_2d?.name).toBe("U2D-1");
    expect(sets[0].teams.webapp?.name).toBe("WEB-1");
    expect(sets[0].teams.roblox?.name).toBe("RBLX-1");
    expect(sets[1].setNumber).toBe(2);
    expect(sets[1].teams.unity_3d?.name).toBe("U3D-2");
    expect(sets[1].teams.roblox).toBeUndefined();
  });
});
