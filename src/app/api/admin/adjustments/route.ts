import { NextRequest, NextResponse } from "next/server";
import { adminDatabase, hasAdminSession, isSameOrigin } from "@/lib/admin-session";
import { validateDelta } from "@/lib/adjustments";

export async function GET(request: NextRequest) {
  try {
    if (!hasAdminSession(request)) return NextResponse.json({ error: "Sign in to admin again" }, { status: 401 });
    const database = adminDatabase();
    const [coins, tickets] = await Promise.all([
      database.from("coin_adjustments").select("*").order("created_at", { ascending: false }).limit(100),
      database.from("ticket_adjustments").select("*").order("created_at", { ascending: false }).limit(100),
    ]);
    if (coins.error || tickets.error) throw new Error("Unable to load adjustment history");
    const target = (row: { target_kind: string; player_id: string | null; team_id: string | null }) => row.target_kind === "player"
      ? { kind: "player", playerId: row.player_id } : { kind: "team", teamId: row.team_id };
    return NextResponse.json({
      coinAdjustments: (coins.data ?? []).map((row) => ({ id: row.id, target: target(row), delta: row.delta, applied: row.applied, reason: row.reason, createdAt: row.created_at })),
      ticketAdjustments: (tickets.data ?? []).map((row) => ({ id: row.id, target: target(row), action: row.action, amount: row.amount, createdAt: row.created_at })),
    }, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "History unavailable" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  if (!isSameOrigin(request)) return NextResponse.json({ error: "Invalid origin" }, { status: 403 });
  try {
    if (!hasAdminSession(request)) return NextResponse.json({ error: "Sign in to admin again" }, { status: 401 });
    const body = await request.json();
    const database = adminDatabase();
    let name: string;
    let args: Record<string, unknown>;
    if (body.action === "reset_team_queue") {
      const teams = await database.from("teams").select("id").is("judge_score", null);
      if (teams.error) throw new Error(teams.error.message);
      const rounds = await database.from("rounds").select("team_id");
      if (rounds.error) throw new Error(rounds.error.message);
      const started = new Set(rounds.data.map((round) => round.team_id));
      const ids = teams.data.filter((team) => !started.has(team.id)).map((team) => team.id);
      if (ids.length) {
        const deleted = await database.from("teams").delete().in("id", ids).is("judge_score", null);
        if (deleted.error) throw new Error(deleted.error.message);
      }
      return NextResponse.json({ ok: true });
    }
    if (body.action === "judge_score") {
      if (typeof body.teamId !== "string" || !body.teamId || !Number.isInteger(body.score) || body.score < 1 || body.score > 100) throw new Error("คะแนนต้องเป็นจำนวนเต็ม 1–100");
      const rounds = await database.from("rounds").select("id").eq("team_id", body.teamId).in("status", ["open", "locked", "revealing"]).limit(1);
      if (rounds.error) throw new Error(rounds.error.message);
      if (rounds.data.length) throw new Error("กรุณาจบรอบของทีมก่อนแก้คะแนน Leaderboard");
      const updated = await database.from("teams").update({ judge_score: body.score }).eq("id", body.teamId).select("id");
      if (updated.error) throw new Error(updated.error.message);
      if (!updated.data.length) throw new Error("ไม่พบทีม");
      return NextResponse.json({ ok: true });
    }
    if (body.action === "delete_queued_set") {
      if (!Array.isArray(body.teamIds) || body.teamIds.length < 1 || body.teamIds.length > 4 || body.teamIds.some((id: unknown) => typeof id !== "string" || !id)) throw new Error("Invalid set");
      const teams = await database.from("teams").select("id,judge_score").in("id", body.teamIds);
      if (teams.error) throw new Error(teams.error.message);
      if (teams.data.length !== new Set(body.teamIds).size || teams.data.some((team) => team.judge_score !== null)) throw new Error("ไม่พบทีม หรือ Set นี้มีผลคะแนนแล้ว");
      const rounds = await database.from("rounds").select("id").in("team_id", body.teamIds).limit(1);
      if (rounds.error) throw new Error(rounds.error.message);
      if (rounds.data.length) throw new Error("ลบได้เฉพาะ Set ที่ยังไม่เคยเริ่มแข่ง");
      const deleted = await database.from("teams").delete().in("id", body.teamIds);
      if (deleted.error) throw new Error(deleted.error.message);
      return NextResponse.json({ ok: true });
    }
    if (body.action === "coins") {
      validateDelta(body.delta);
      const kind = body.target?.kind;
      const id = kind === "player" ? body.target.playerId : body.target?.teamId;
      if (!["player", "team"].includes(kind) || typeof id !== "string" || !id) throw new Error("Invalid target");
      if (body.reason != null && (typeof body.reason !== "string" || body.reason.length > 1000)) throw new Error("Reason must be at most 1000 characters");
      name = "admin_adjust_coins";
      args = { p_kind: kind, p_id: id, p_delta: body.delta, p_reason: body.reason?.trim() || null };
    } else if (body.action === "tickets") {
      validateDelta(body.delta);
      if (typeof body.playerId !== "string" || !body.playerId) throw new Error("Invalid player");
      name = "admin_adjust_player_tickets";
      args = { p_player: body.playerId, p_delta: body.delta };
    } else if (body.action === "override") {
      if (typeof body.teamId !== "string" || !body.teamId || ![null, "grant", "revoke"].includes(body.override)) throw new Error("Invalid team override");
      name = "admin_set_team_ticket_override";
      args = { p_team: body.teamId, p_override: body.override };
    } else {
      throw new Error("Invalid action");
    }
    const { data, error } = await database.rpc(name, args);
    if (error) throw new Error(error.message);
    return NextResponse.json(body.action === "coins" ? { applied: data } : body.action === "tickets" ? { tickets: data } : { ok: true });
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : "Adjustment failed" }, { status: 400 });
  }
}
