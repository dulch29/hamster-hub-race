import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LocalGameStore } from "./local-store";

const storage = new Map<string, string>();
const storageKey = "hamsterhub_live_snapshot_v1";

beforeEach(() => {
  storage.clear();
  vi.stubGlobal("window", { localStorage: {
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => storage.set(key, value),
  } });
});
afterEach(() => vi.unstubAllGlobals());

describe("local admin rewards", () => {
  it("toggles tracks without deleting players or balances and rejects disabled joins", async () => {
    const store = new LocalGameStore();
    const playerId = await store.joinPlayer("Ham", "portfolio");
    await store.adjustCoins({ kind: "player", playerId }, 50);
    await store.setTrackEnabled("portfolio", false);
    expect((await store.getSnapshot()).disabledTrackIds).toContain("portfolio");
    expect((await store.getSnapshot()).players[0].coins).toBe(150);
    await expect(store.joinPlayer("New", "portfolio")).rejects.toThrow();
    await expect(store.addTeam("Hidden", "portfolio")).rejects.toThrow();
    await store.setTrackEnabled("portfolio", true);
    expect((await store.getSnapshot()).disabledTrackIds).not.toContain("portfolio");
    await store.setTrackEnabled("portfolio", false);
    await store.setTrackEnabled("roblox", false);
    await store.setTrackEnabled("webapp", false);
    await store.setTrackEnabled("unity_2d", false);
    await expect(store.setTrackEnabled("unity_3d", false)).rejects.toThrow();
  });
  it("prevents disabling a track during an active round", async () => {
    const store = new LocalGameStore();
    await store.addTeam("Team", "webapp");
    await store.openSet([(await store.getSnapshot()).teams[0].id], 1);
    await expect(store.setTrackEnabled("webapp", false)).rejects.toThrow();
  });
  it("supports portfolio players and teams", async () => {
    const store = new LocalGameStore();
    const playerId = await store.joinPlayer("Portfolio Ham", "portfolio");
    await store.addTeam("My Portfolio", "portfolio");
    const snapshot = await store.getSnapshot();
    expect(snapshot.players.find((player) => player.id === playerId)?.trackId).toBe("portfolio");
    expect(snapshot.teams[0].trackId).toBe("portfolio");
  });
  it("resets all teams and rounds while preserving players, wallets and tickets", async () => {
    const store = new LocalGameStore();
    const playerId = await store.joinPlayer("Ham", "webapp");
    await store.adjustCoins({ kind: "player", playerId }, 50);
    await store.adjustPlayerTickets(playerId, 3);
    await store.addTeam("Started", "webapp");
    await store.addTeam("Queued", "unity_3d");
    const teamId = (await store.getSnapshot()).teams[0].id;
    await store.openSet([teamId], 1);
    const before = await store.getSnapshot();
    await store.resetTeamQueue();
    const after = await store.getSnapshot();
    expect(after.players).toEqual(before.players);
    expect(after.rounds).toEqual([]);
    expect(after.bets).toEqual([]);
    expect(after.teams).toEqual([]);
    expect(after.activeRoundId).toBeNull();
    expect(after.players[0]).toMatchObject({ coins: 150, tickets: 3 });
  });
  it("corrects leaderboard scores without changing historical bets or balances", async () => {
    const store = new LocalGameStore();
    await store.addTeam("Team", "webapp");
    const playerId = await store.joinPlayer("Ham", "webapp");
    const teamId = (await store.getSnapshot()).teams[0].id;
    await store.updateJudgeScore(teamId, 99);
    const snapshot = await store.getSnapshot();
    expect(snapshot.teams[0].judgeScore).toBe(99);
    expect(snapshot.players.find((player) => player.id === playerId)?.coins).toBe(100);
    expect(snapshot.rounds).toEqual([]);
    await expect(store.updateJudgeScore(teamId, 101)).rejects.toThrow();
    await expect(store.updateJudgeScore(teamId, 1.5)).rejects.toThrow();
    await expect(store.updateJudgeScore("missing", 50)).rejects.toThrow();
    await store.openSet([teamId], 1);
    await expect(store.updateJudgeScore(teamId, 50)).rejects.toThrow();
    expect((await store.getSnapshot()).teams[0].judgeScore).toBe(99);
  });
  it("deletes only queued teams and protects teams with rounds", async () => {
    const store = new LocalGameStore();
    await store.addTeam("Keep", "webapp");
    await store.addTeam("Duplicate", "webapp");
    const [keep, duplicate] = (await store.getSnapshot()).teams;
    await store.deleteQueuedSet([duplicate.id]);
    expect((await store.getSnapshot()).teams.map((team) => team.id)).toEqual([keep.id]);
    await store.openSet([keep.id], 1);
    await expect(store.deleteQueuedSet([keep.id])).rejects.toThrow();
    expect((await store.getSnapshot()).teams).toHaveLength(1);
  });
  it("adjusts both wallets, keeps private history, and reports actual removals", async () => {
    const store = new LocalGameStore();
    const playerId = await store.joinPlayer("Ham", "webapp");
    await store.addTeam("Team", "webapp");
    const teamId = (await store.getSnapshot()).teams[0].id;
    const listener = vi.fn();
    const unsubscribe = store.subscribe(listener);
    expect(await store.adjustCoins({ kind: "player", playerId }, -150, "private reason")).toEqual({ applied: -100 });
    expect(await store.adjustCoins({ kind: "team", teamId }, 20)).toEqual({ applied: 20 });
    expect(await store.adjustCoins({ kind: "team", teamId }, -50)).toEqual({ applied: -20 });
    const snapshot = await store.getSnapshot();
    expect(snapshot.players[0].coins).toBe(0);
    expect(snapshot.teams[0].coins).toBe(0);
    expect(snapshot.coinAdjustments).toEqual([]);
    expect(JSON.stringify(listener.mock.calls)).not.toContain("private reason");
    const logs = await store.getAdminAdjustments();
    expect(logs.coinAdjustments[0]).toMatchObject({ applied: -100, delta: -150, reason: "private reason" });
    unsubscribe();
  });
  it("clamps tickets, logs overrides, and clears event state", async () => {
    const store = new LocalGameStore();
    const playerId = await store.joinPlayer("Ham", "webapp");
    await store.addTeam("Team", "webapp");
    const teamId = (await store.getSnapshot()).teams[0].id;
    expect(await store.adjustPlayerTickets(playerId, 3)).toEqual({ tickets: 3 });
    expect(await store.adjustPlayerTickets(playerId, -8)).toEqual({ tickets: 0 });
    await store.setTeamTicketOverride(teamId, "grant");
    expect((await store.getSnapshot()).teams[0].ticketOverride).toBe("grant");
    await store.setTeamTicketOverride(teamId, null);
    const logs = await store.getAdminAdjustments();
    expect(logs.ticketAdjustments[1]).toMatchObject({ action: "remove", amount: 3 });
    expect(logs.ticketAdjustments[3].action).toBe("clear_override");
    await store.resetEvent();
    expect(await store.getAdminAdjustments()).toEqual({ coinAdjustments: [], ticketAdjustments: [] });
    expect((await store.getSnapshot()).teams).toEqual([]);
  });
  it("upgrades existing saved players and teams without losing balances", async () => {
    storage.set(storageKey, JSON.stringify({ teams: [{ id: "team" }], players: [{ id: "player", coins: 42 }], rounds: [], bets: [], activeRoundId: null }));
    const snapshot = await new LocalGameStore().getSnapshot();
    expect(snapshot.teams[0]).toMatchObject({ coins: 0, ticketOverride: null });
    expect(snapshot.players[0]).toMatchObject({ coins: 42, tickets: 0 });
  });
  it("rejects missing targets and invalid amounts without writing history", async () => {
    const store = new LocalGameStore();
    const playerId = await store.joinPlayer("Ham", "webapp");
    await expect(store.adjustCoins({ kind: "team", teamId: "missing" }, 5)).rejects.toThrow();
    await expect(store.adjustPlayerTickets(playerId, 1.2)).rejects.toThrow();
    await expect(store.setTeamTicketOverride("missing", "grant")).rejects.toThrow();
    expect((await store.getAdminAdjustments()).ticketAdjustments).toEqual([]);
  });
});
