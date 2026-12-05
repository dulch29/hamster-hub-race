import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { Player, Team } from "@/types/game";

vi.mock("next/navigation", () => ({
  usePathname: () => "/",
}));

import { ArcadeNav } from "./ArcadeNav";
import { LeaderboardTabs } from "@/components/leaderboard/LeaderboardTabs";

const EMOJI_OR_DINGBAT_REGEX = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

describe("ArcadeNav SSR markup", () => {
  const player: Player = {
    id: "ply-1",
    nickname: "VoltHam",
    trackId: "unity_3d",
    tickets: 0, avatarIndex: 2,
    coins: 120,
    streak: 3,
    bestStreak: 3,
    lastBailoutRoundId: null,
    createdAt: "2026-01-01T00:00:00Z",
  };

  it("renders mute/unmute toggle with aria-pressed, player wallet, and zero emoji", () => {
    const html = renderToStaticMarkup(
      React.createElement(ArcadeNav, { currentPlayer: player })
    );

    expect(html).toContain("HAMSTER HUB");
    expect(html).toContain("VoltHam");
    expect(html).toContain("120");
    expect(html).toContain('aria-pressed="false"');
    expect(html).toContain("ปิดเสียงเอฟเฟกต์");
    expect(html).toContain("<svg");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });
});

describe("LeaderboardTabs SSR markup", () => {
  const teams: Team[] = [
    {
      id: "tm-1",
      name: "Team Nova",
      trackId: "webapp",
      judgeScore: 95,
      coins: 0, ticketOverride: null, orderIndex: 0,
    },
  ];
  const players: Player[] = [
    {
      id: "ply-1",
      nickname: "VoltHam",
      trackId: "webapp",
      tickets: 0, avatarIndex: 1,
      coins: 150,
      streak: 2,
      bestStreak: 2,
      lastBailoutRoundId: null,
      createdAt: "2026-01-01T00:00:00Z",
    },
  ];

  it("renders lazy-loaded async-decoded images and zero emoji", () => {
    const html = renderToStaticMarkup(
      React.createElement(LeaderboardTabs, {
        teams,
        players,
        currentPlayerId: "ply-1",
      })
    );

    expect(html).toContain("Team Nova");
    expect(html).toContain('loading="lazy"');
    expect(html).toContain('decoding="async"');
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });
});
