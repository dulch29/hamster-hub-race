import * as React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { TRACK_MAP, TrackId, TrackRacePosition } from "@/types/game";
import { HamsterRaceTrack } from "./HamsterRaceTrack";
import { getHamsterRunFrames } from "./HamsterSprite";

const EMOJI_OR_DINGBAT_REGEX = /[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/u;

describe("getHamsterRunFrames", () => {
  it("returns 4 run frames for webapp and 2 run frames for the other 3 tracks", () => {
    expect(getHamsterRunFrames(TRACK_MAP.webapp)).toEqual([
      "/sprites/hamsters/winter_white_run_1.png",
      "/sprites/hamsters/winter_white_run_2.png",
      "/sprites/hamsters/winter_white_run_3.png",
      "/sprites/hamsters/winter_white_run_4.png",
    ]);

    expect(getHamsterRunFrames(TRACK_MAP.unity_3d)).toEqual([
      "/sprites/hamsters/syrian_run_1.png",
      "/sprites/hamsters/syrian_run_2.png",
    ]);

    expect(getHamsterRunFrames(TRACK_MAP.unity_2d)).toEqual([
      "/sprites/hamsters/roborovski_run_1.png",
      "/sprites/hamsters/roborovski_run_2.png",
    ]);

    expect(getHamsterRunFrames(TRACK_MAP.roblox)).toEqual([
      "/sprites/hamsters/campbell_run_1.png",
      "/sprites/hamsters/campbell_run_2.png",
    ]);
  });
});

describe("HamsterRaceTrack SSR markup", () => {
  const positions: Record<TrackId, TrackRacePosition> = {
    portfolio: { trackId: "portfolio", segment: 0, betCount: 0, accuracyRate: 0, avgJudgeScore: 0 },
    unity_3d: {
      trackId: "unity_3d",
      segment: 6,
      betCount: 4,
      accuracyRate: 0.5,
      avgJudgeScore: 80,
    },
    unity_2d: {
      trackId: "unity_2d",
      segment: 3,
      betCount: 2,
      accuracyRate: 0.25,
      avgJudgeScore: 70,
    },
    webapp: {
      trackId: "webapp",
      segment: 8,
      betCount: 7,
      accuracyRate: 0.8,
      avgJudgeScore: 92,
    },
    roblox: {
      trackId: "roblox",
      segment: 1,
      betCount: 1,
      accuracyRate: 0,
      avgJudgeScore: 0,
    },
  };

  it("renders GPU scaleX rails, async-decoded sprites, and zero transition-[width] or transition-all", () => {
    const html = renderToStaticMarkup(
      React.createElement(HamsterRaceTrack, {
        positions,
        cheers: [
          {
            id: "chr-1",
            trackId: "webapp",
            nickname: "Player1",
            kind: "fire",
            timestamp: 1000,
          },
        ],
        overdrive: true,
      })
    );

    expect(html).toContain("origin-left");
    expect(html).toContain("scaleX(0.8)");
    expect(html).toContain("scaleX(0.6)");
    expect(html).toContain('decoding="async"');
    expect(html).toContain("OVERDRIVE");
    expect(html).not.toContain("transition-[width]");
    expect(html).not.toContain("transition-[left]");
    expect(html).not.toContain("transition-all");
    expect(html).not.toMatch(EMOJI_OR_DINGBAT_REGEX);
  });
});
