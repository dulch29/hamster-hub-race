import { beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const { authenticated, rpc, database } = vi.hoisted(() => {
  const rpc = vi.fn();
  return { authenticated: vi.fn(), rpc, database: vi.fn(() => ({ rpc })) };
});
vi.mock("@/lib/admin-session", () => ({
  hasAdminSession: authenticated,
  isSameOrigin: (request: NextRequest) => request.headers.get("origin") === request.nextUrl.origin,
  adminDatabase: database,
}));
import { POST } from "./route";

function request(body: object, origin = "http://localhost:3000") {
  return new NextRequest("http://localhost:3000/api/admin/adjustments", {
    method: "POST", headers: { origin, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
}

beforeEach(() => {
  vi.clearAllMocks();
  authenticated.mockReturnValue(true);
  rpc.mockResolvedValue({ data: 20, error: null });
});

describe("admin adjustment API", () => {
  it.each([
    [{ action: "coins", target: { kind: "player", playerId: "player-1" }, delta: -50, reason: " correction " }, "admin_adjust_coins", { p_kind: "player", p_id: "player-1", p_delta: -50, p_reason: "correction" }, { applied: 20 }],
    [{ action: "coins", target: { kind: "team", teamId: "team-1" }, delta: 50 }, "admin_adjust_coins", { p_kind: "team", p_id: "team-1", p_delta: 50, p_reason: null }, { applied: 20 }],
    [{ action: "tickets", playerId: "player-1", delta: 2 }, "admin_adjust_player_tickets", { p_player: "player-1", p_delta: 2 }, { tickets: 20 }],
    [{ action: "override", teamId: "team-1", override: null }, "admin_set_team_ticket_override", { p_team: "team-1", p_override: null }, { ok: true }],
  ])("maps an authorized request to the correct RPC", async (body, name, args, expected) => {
    const response = await POST(request(body as object));
    expect(response.status).toBe(200);
    expect(rpc).toHaveBeenCalledWith(name, args);
    expect(await response.json()).toEqual(expected);
  });
  it("rejects anonymous requests before constructing the privileged client", async () => {
    authenticated.mockReturnValue(false);
    expect((await POST(request({ action: "tickets", playerId: "p", delta: 1 }))).status).toBe(401);
    expect(database).not.toHaveBeenCalled();
  });
  it("rejects cross-origin changes", async () => {
    expect((await POST(request({ action: "tickets" }, "https://other.example"))).status).toBe(403);
    expect(rpc).not.toHaveBeenCalled();
  });
  it.each([
    { action: "tickets", playerId: "p", delta: 0 },
    { action: "tickets", playerId: "p", delta: 1.5 },
    { action: "coins", target: { kind: "unknown", teamId: "t" }, delta: 1 },
    { action: "override", teamId: "t", override: "invalid" },
  ])("rejects invalid mutation input", async (body) => {
    expect((await POST(request(body))).status).toBe(400);
    expect(rpc).not.toHaveBeenCalled();
  });
  it("propagates RPC failures without claiming success", async () => {
    rpc.mockResolvedValue({ data: null, error: { message: "Target not found" } });
    const response = await POST(request({ action: "tickets", playerId: "missing", delta: 2 }));
    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({ error: "Target not found" });
  });
});
