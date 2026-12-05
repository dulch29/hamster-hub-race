import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import {
  calculateHypeLevel,
  clampPredictionScore,
  computeProgressScaleX,
  resolveDefaultRoundId,
} from "@/lib/betting-helpers";
import { Bet, Player, Round, Team } from "@/types/game";
import { BettingPanel } from "./BettingPanel";

const EMOJI_OR_DINGBAT_REGEX = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

const sampleTeams: Team[] = [
  { id: "tm-1", name: "Alpha", trackId: "unity_3d", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 0 },
  { id: "tm-2", name: "Beta", trackId: "unity_2d", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 1 },
  { id: "tm-3", name: "Gamma", trackId: "webapp", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 2 },
  { id: "tm-4", name: "Delta", trackId: "roblox", judgeScore: null, coins: 0, ticketOverride: null, orderIndex: 3 },
];

const sampleRounds: Round[] = [
  {
    id: "rnd-1",
    teamId: "tm-1",
    setNumber: 1,
    status: "open",
    actualScore: null,
    openedAt: "2026-01-01T00:00:00Z",
    settledAt: null,
    trackBonusAwarded: false,
  },
  {
    id: "rnd-2",
    teamId: "tm-2",
    setNumber: 1,
    status: "open",
    actualScore: null,
    openedAt: "2026-01-01T00:00:00Z",
    settledAt: null,
    trackBonusAwarded: false,
  },
  {
    id: "rnd-3",
    teamId: "tm-3",
    setNumber: 1,
    status: "open",
    actualScore: null,
    openedAt: "2026-01-01T00:00:00Z",
    settledAt: null,
    trackBonusAwarded: false,
  },
  {
    id: "rnd-4",
    teamId: "tm-4",
    setNumber: 1,
    status: "open",
    actualScore: null,
    openedAt: "2026-01-01T00:00:00Z",
    settledAt: null,
    trackBonusAwarded: false,
  },
];

const samplePlayer: Player = {
  id: "ply-1",
  nickname: "HamsterOne",
  trackId: "webapp",
  tickets: 0, avatarIndex: 2,
  coins: 100,
  streak: 1,
  bestStreak: 1,
  lastBailoutRoundId: null,
  createdAt: "2026-01-01T00:00:00Z",
};

describe("betting-helpers", () => {
  it("clamps prediction scores cleanly between 1 and 100", () => {
    expect(clampPredictionScore(0)).toBe(1);
    expect(clampPredictionScore(-15)).toBe(1);
    expect(clampPredictionScore(105)).toBe(100);
    expect(clampPredictionScore(82.6)).toBe(83);
    expect(clampPredictionScore(Number.NaN)).toBe(1);
    expect(clampPredictionScore(Number.POSITIVE_INFINITY)).toBe(1);
  });

  it("computes normalized GPU scaleX values in [0, 1]", () => {
    expect(computeProgressScaleX(0)).toBe(0);
    expect(computeProgressScaleX(-20)).toBe(0);
    expect(computeProgressScaleX(50)).toBe(0.5);
    expect(computeProgressScaleX(140)).toBe(1);
    expect(computeProgressScaleX(30, 60)).toBe(0.5);
    expect(computeProgressScaleX(Number.NaN)).toBe(0);
    expect(computeProgressScaleX(10, 0)).toBe(0);
  });

  it("resolves default round prioritizing valid selection, then player track, then first active", () => {
    const teamById = new Map(sampleTeams.map((t) => [t.id, t]));

    expect(resolveDefaultRoundId([], "rnd-1", samplePlayer, teamById)).toBeNull();
    expect(
      resolveDefaultRoundId(sampleRounds, "rnd-2", samplePlayer, teamById)
    ).toBe("rnd-2");
    expect(
      resolveDefaultRoundId(sampleRounds, "stale-id", samplePlayer, teamById)
    ).toBe("rnd-3");
    expect(
      resolveDefaultRoundId(sampleRounds, null, samplePlayer, teamById)
    ).toBe("rnd-3");
    expect(resolveDefaultRoundId(sampleRounds, null, null, teamById)).toBe(
      "rnd-1"
    );
  });

  it("calculates hype level capped at 100", () => {
    expect(calculateHypeLevel(0, 0)).toBe(0);
    expect(calculateHypeLevel(2, 3)).toBe(40);
    expect(calculateHypeLevel(10, 10)).toBe(100);
    expect(calculateHypeLevel(-3, -2)).toBe(0);
  });
});

describe("BettingPanel SSR markup", () => {
  it("renders 4-track switcher, GPU scaleX bars, hover glint/zap layers, and zero transition-[width] or emoji", () => {
    const html = renderToStaticMarkup(
      React.createElement(BettingPanel, {
        player: samplePlayer,
        activeRounds: sampleRounds,
        teams: sampleTeams,
        playerBets: [],
        hypeLevel: 65,
        countdownSecondsLeft: 9,
        onPlaceBet: vi.fn().mockResolvedValue(undefined),
        onCheer: vi.fn().mockResolvedValue(undefined),
        onOpenBailout: vi.fn(),
      })
    );

    expect(html).toContain("ARENA HYPE METER");
    expect(html).toContain("scaleX(0.65)");
    expect(html).toContain("scaleX(0.8)");
    expect(html).toContain("origin-left");
    expect(html).toContain("zzz-glint-layer");
    expect(html).toContain("zzz-zap-layer");
    expect(html).toContain("LOCK IN 25 COIN @ 80 คะแนน");
    expect(html).not.toContain("transition-[width]");
    expect(html).not.toContain("transition-all");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });

  it("renders locked bet summary and cheer deck with hover glint/zap when player already bet", () => {
    const existingBet: Bet = {
      id: "bet-1",
      roundId: "rnd-1",
      playerId: samplePlayer.id,
      predictedScore: 88,
      wager: 25,
      payout: null,
      tier: null,
      createdAt: "2026-01-01T00:00:00Z",
    };

    const html = renderToStaticMarkup(
      React.createElement(BettingPanel, {
        player: samplePlayer,
        activeRounds: [sampleRounds[0]],
        teams: sampleTeams,
        playerBets: [existingBet],
        hypeLevel: 100,
        onPlaceBet: vi.fn().mockResolvedValue(undefined),
        onCheer: vi.fn().mockResolvedValue(undefined),
        onOpenBailout: vi.fn(),
      })
    );

    expect(html).toContain("OVERDRIVE 100%");
    expect(html).toContain("รอลุ้นผล");
    expect(html).toContain("SEED");
    expect(html).toContain("BLAZE");
    expect(html).toContain("HYPE");
    expect(html).toContain("zzz-glint-layer");
    expect(html).toContain("zzz-zap-layer");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });
});
