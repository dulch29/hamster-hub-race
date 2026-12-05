import { describe, expect, it } from "vitest";
import { applyCoinDelta, MAX_BALANCE } from "./adjustments";
import { rankOfficialTeams, formatPatExportCsv, formatPatSummaryText } from "./game-engine";
import { Team } from "@/types/game";

describe("reward balances", () => {
  it("adds coins and clamps removals to zero", () => {
    expect(applyCoinDelta(100, 50)).toBe(150);
    expect(applyCoinDelta(20, -50)).toBe(0);
    expect(applyCoinDelta(0, -1)).toBe(0);
  });
  it.each([0, 0.5, NaN, Infinity, MAX_BALANCE + 1])("rejects invalid delta %s", (delta) => {
    expect(() => applyCoinDelta(100, delta)).toThrow();
  });
  it("rejects balances that overflow database integers", () => {
    expect(() => applyCoinDelta(MAX_BALANCE, 1)).toThrow();
  });
});

describe("team ticket eligibility", () => {
  const teams: Team[] = Array.from({ length: 17 }, (_, index) => ({
    id: `team-${index}`, name: `Team ${index}`, trackId: "webapp", judgeScore: 100 - index,
    orderIndex: index, coins: 0, ticketOverride: null,
  }));
  it("grants outside Top 15, revokes within it, and preserves rank", () => {
    const overridden = teams.map((team, index) => ({ ...team, ticketOverride: index === 0 ? "revoke" as const : index === 16 ? "grant" as const : null }));
    const ranked = rankOfficialTeams(overridden);
    expect(ranked[0]).toMatchObject({ rank: 1, isTop15: true, hasTicket: false, ticketSource: null });
    expect(ranked[16]).toMatchObject({ rank: 17, isTop15: false, hasTicket: true, ticketSource: "admin" });
    expect(rankOfficialTeams(teams)[0]).toMatchObject({ hasTicket: true, ticketSource: "top15" });
    expect(rankOfficialTeams(teams)[16].hasTicket).toBe(false);
    expect(formatPatExportCsv(overridden)).toContain("1,Team 0,WebApp,100,NO");
    expect(formatPatExportCsv(overridden)).toContain("17,Team 16,WebApp,84,YES");
    expect(formatPatSummaryText(overridden)).not.toContain("#1 Team 0");
    expect(formatPatSummaryText(overridden)).toContain("#17 Team 16 (WebApp) — 84 คะแนน (Admin)");
  });
  it("can grant an unscored team without assigning it a rank", () => {
    const [team] = rankOfficialTeams([{ ...teams[0], judgeScore: null, ticketOverride: "grant" }]);
    expect(team).toMatchObject({ rank: null, isTop15: false, hasTicket: true, ticketSource: "admin" });
  });
});
