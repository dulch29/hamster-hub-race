import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { CrowdState, Player } from "@/types/game";
import { CrowdPromenade, detectNewCrowdWarpIds } from "./CrowdPromenade";

const EMOJI_OR_DINGBAT_REGEX = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

describe("detectNewCrowdWarpIds", () => {
  it("stays unhydrated when initial crowd batch is empty", () => {
    const res = detectNewCrowdWarpIds({
      crowdIds: [],
      seenIds: new Set(),
      hydrated: false,
    });
    expect(res.nextHydrated).toBe(false);
    expect(res.warpIds).toEqual([]);
    expect(res.nextSeenIds.size).toBe(0);
  });

  it("hydrates on first populated batch without triggering warp-in for existing players", () => {
    const res = detectNewCrowdWarpIds({
      crowdIds: ["p1", "p2", "p3"],
      seenIds: new Set(),
      hydrated: false,
    });
    expect(res.nextHydrated).toBe(true);
    expect(res.warpIds).toEqual([]);
    expect(Array.from(res.nextSeenIds)).toEqual(["p1", "p2", "p3"]);
  });

  it("detects genuinely new crowd joins after hydration while ignoring already-seen updates", () => {
    const first = detectNewCrowdWarpIds({
      crowdIds: ["p1", "p2"],
      seenIds: new Set(),
      hydrated: false,
    });

    const second = detectNewCrowdWarpIds({
      crowdIds: ["p1", "p2"],
      seenIds: first.nextSeenIds,
      hydrated: first.nextHydrated,
    });
    expect(second.warpIds).toEqual([]);

    const third = detectNewCrowdWarpIds({
      crowdIds: ["p1", "p2", "p4"],
      seenIds: second.nextSeenIds,
      hydrated: second.nextHydrated,
    });
    expect(third.warpIds).toEqual(["p4"]);
    expect(third.nextSeenIds.has("p4")).toBe(true);
  });

  it("defers self warp-in when deferPlayerId matches while marking id as seen", () => {
    const res = detectNewCrowdWarpIds({
      crowdIds: ["p1", "self-1", "p5"],
      seenIds: new Set(["p1"]),
      hydrated: true,
      deferPlayerId: "self-1",
    });

    expect(res.warpIds).toEqual(["p5"]);
    expect(res.nextSeenIds.has("self-1")).toBe(true);
    expect(res.nextSeenIds.has("p5")).toBe(true);
  });
});

describe("CrowdPromenade SSR markup", () => {
  const crowdMap: Record<string, CrowdState> = {
    "p-1": {
      playerId: "p-1",
      nickname: "NongHam",
      trackId: "unity_3d",
      avatarIndex: 1,
      x: 35,
      y: 55,
      jumping: false,
      facing: "right",
      updatedAt: 1000,
    },
    "p-2": {
      playerId: "p-2",
      nickname: "SkyDev",
      trackId: "webapp",
      avatarIndex: 3,
      x: 70,
      y: 42,
      jumping: false,
      facing: "left",
      updatedAt: 2000,
    },
  };

  const currentPlayer: Player = {
    id: "p-1",
    nickname: "NongHam",
    trackId: "unity_3d",
    tickets: 0, avatarIndex: 1,
    coins: 100,
    streak: 0,
    bestStreak: 0,
    lastBailoutRoundId: null,
    createdAt: "2026-01-01T00:00:00Z",
  };

  it("renders crowd avatars, JUMP button, and zero transition-[left,top] or emoji", () => {
    const html = renderToStaticMarkup(
      React.createElement(CrowdPromenade, {
        crowdMap,
        currentPlayer,
        isStage: false,
        warpSelfTrigger: 0,
      })
    );

    expect(html).toContain("YOU (NongHam)");
    expect(html).toContain("SkyDev");
    expect(html).toContain("JUMP");
    expect(html).toContain('decoding="async"');
    expect(html).not.toContain("transition-[left,top]");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });

  it("omits JUMP and reticle cursor on stage view", () => {
    const html = renderToStaticMarkup(
      React.createElement(CrowdPromenade, {
        crowdMap,
        currentPlayer: null,
        isStage: true,
      })
    );

    expect(html).toContain("NongHam");
    expect(html).toContain("SkyDev");
    expect(html).not.toContain("JUMP");
    expect(html).not.toContain("MOVE");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });
});
