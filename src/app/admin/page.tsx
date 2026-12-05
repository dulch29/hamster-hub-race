"use client";

import { RewardsAdmin } from "@/components/admin/RewardsAdmin";
import { JudgeScoreAdmin } from "@/components/admin/JudgeScoreAdmin";
import { TrackAdmin } from "@/components/admin/TrackAdmin";

import * as React from "react";
import Link from "next/link";
import { Copy, Download, Lock, Play, RotateCcw, Sparkles, Timer } from "lucide-react";
import { LeaderboardTabs } from "@/components/leaderboard/LeaderboardTabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import {
  buildTeamSets,
  formatPatExportCsv,
  formatPatSummaryText,
} from "@/lib/game-engine";
import { useGameStore } from "@/lib/store";
import { TRACKS, TRACK_MAP, Team, TrackId } from "@/types/game";

const ADMIN_PIN = process.env.NEXT_PUBLIC_ADMIN_PIN || "1234";
const PIN_SESSION_KEY = "hamsterhub_admin_unlocked";

export default function AdminPage() {
  const { store, snapshot, countdownSecondsLeft, activeRounds } = useGameStore();
  const enabledTracks = TRACKS.filter((track) => !(snapshot.disabledTrackIds ?? []).includes(track.id));
  const lockTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const statusTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  const [unlocked, setUnlocked] = React.useState(false);
  const [pinInput, setPinInput] = React.useState("");
  const [pinError, setPinError] = React.useState<string | null>(null);

  const [newTeamName, setNewTeamName] = React.useState("");
  const [newTeamTrack, setNewTeamTrack] = React.useState<TrackId>("unity_3d");
  React.useEffect(() => {
    if (enabledTracks.length && !enabledTracks.some((track) => track.id === newTeamTrack)) setNewTeamTrack(enabledTracks[0].id);
  }, [snapshot.disabledTrackIds, newTeamTrack]);
  const [bulkText, setBulkText] = React.useState("");
  const [scoresByRound, setScoresByRound] = React.useState<Record<string, number>>({});
  const [statusMsg, setStatusMsg] = React.useState<string | null>(null);
  const actionPending = React.useRef(false);
  const [actionBusy, setActionBusy] = React.useState(false);

  async function runAdminAction(action: () => Promise<void>) {
    if (actionPending.current) return;
    actionPending.current = true;
    setActionBusy(true);
    try {
      await action();
    } catch (error) {
      flashStatus(error instanceof Error ? error.message : "ดำเนินการไม่สำเร็จ");
    } finally {
      setTimeout(() => { actionPending.current = false; setActionBusy(false); }, 700);
    }
  }

  React.useEffect(() => {
    let active = true;
    if (store.mode === "supabase") {
      fetch("/api/admin/session", { cache: "no-store" })
        .then((response) => response.json())
        .then((result) => { if (active && result.authenticated) setUnlocked(true); })
        .catch(() => {});
    }
    if (typeof window !== "undefined") {
      try {
        if (store.mode === "local" && window.sessionStorage.getItem(PIN_SESSION_KEY) === "1") {
          setUnlocked(true);
        }
      } catch {
        // Ignore restricted sessionStorage access
      }
    }
    return () => {
      active = false;
      if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
      if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    setScoresByRound((prev) => {
      const next = { ...prev };
      for (const r of activeRounds) {
        if (next[r.id] === undefined) {
          next[r.id] = r.actualScore ?? 85;
        }
      }
      return next;
    });
  }, [activeRounds]);

  const flashStatus = React.useCallback((msg: string) => {
    setStatusMsg(msg);
    if (statusTimerRef.current) clearTimeout(statusTimerRef.current);
    statusTimerRef.current = setTimeout(() => {
      statusTimerRef.current = null;
      setStatusMsg(null);
    }, 3500);
  }, []);

  const handleUnlock = async (e: React.FormEvent) => {
    e.preventDefault();
    if (store.mode === "supabase") {
      try {
        const response = await fetch("/api/admin/session", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ pin: pinInput.trim() }) });
        const result = await response.json();
        if (!response.ok) throw new Error(result.error);
        setUnlocked(true);
        setPinError(null);
        setPinInput("");
      } catch (error) {
        setPinError(error instanceof Error ? error.message : "Unable to sign in");
      }
      return;
    }
    if (pinInput.trim() === ADMIN_PIN) {
      setUnlocked(true);
      setPinError(null);
      try {
        window.sessionStorage.setItem(PIN_SESSION_KEY, "1");
      } catch {
        // Ignore restricted sessionStorage access
      }
    } else {
      setPinError("รหัส PIN ไม่ถูกต้อง (ค่าเริ่มต้น: 1234)");
    }
  };

  const handleAddTeam = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTeamName.trim()) return;
    await runAdminAction(async () => {
    await store.addTeam(newTeamName, newTeamTrack);
    setNewTeamName("");
    flashStatus("เพิ่มทีมเรียบร้อยแล้ว");
    });
  };

  const parseTrackToken = (raw?: string): TrackId => {
    const t = (raw ?? "").trim().toLowerCase().replace(/\s+/g, "");
    if (t.includes("3d") || t === "u3d") return "unity_3d";
    if (t.includes("2d") || t === "u2d") return "unity_2d";
    if (t.includes("web")) return "webapp";
    if (t.includes("roblox") || t === "rblx") return "roblox";
    if (t.includes("portfolio") || t === "port" || t.includes("ส่วนตัว")) return "portfolio";
    return newTeamTrack;
  };

  const handleBulkImport = async () => {
    const lines = bulkText
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter(Boolean);
    if (lines.length === 0) return;

    const entries = lines
      .map((line) => {
        const [namePart, trackPart] = line.split(/[,\t|]/);
        return {
          name: (namePart ?? "").trim(),
          trackId: parseTrackToken(trackPart),
        };
      })
      .filter((e) => e.name.length > 0);

    if (entries.length === 0) return;
    await runAdminAction(async () => {
    await store.bulkAddTeams(entries);
    setBulkText("");
    flashStatus(`นำเข้า ${entries.length} ทีมเรียบร้อยแล้ว`);
    });
  };

  const handleDownloadCsv = () => {
    const csv = formatPatExportCsv(snapshot.teams);
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "hamsterhub-leaderboard-for-pat.csv";
    a.click();
    URL.revokeObjectURL(url);
    flashStatus("ดาวน์โหลด CSV สำหรับพี่ pat แล้ว");
  };

  const handleCopySummary = async () => {
    const text = formatPatSummaryText(snapshot.teams);
    await navigator.clipboard.writeText(text);
    flashStatus("คัดลอกสรุป Top 15 ลง Clipboard แล้ว");
  };

  const teamSets = React.useMemo(
    () => buildTeamSets(snapshot.teams.filter((team) => !(snapshot.disabledTrackIds ?? []).includes(team.trackId))),
    [snapshot.teams, snapshot.disabledTrackIds]
  );
  const teamById = React.useMemo(() => {
    const map = new Map<string, Team>();
    for (const t of snapshot.teams) map.set(t.id, t);
    return map;
  }, [snapshot.teams]);

  if (!unlocked) {
    return (
      <div className="min-h-screen bg-background flex items-center justify-center p-4">
        <Card className="w-full max-w-sm">
          <CardHeader>
            <CardTitle>Staff Control Panel (Admin)</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleUnlock} className="flex flex-col gap-4">
              <div className="flex flex-col gap-1.5">
                <label htmlFor="admin-pin" className="text-sm font-medium">
                  กรอกรหัส PIN สตาฟฟ์
                </label>
                <Input
                  id="admin-pin"
                  type="password"
                  autoComplete="current-password"
                  placeholder="PIN"
                  value={pinInput}
                  onChange={(e) => setPinInput(e.target.value)}
                  autoFocus
                />
              </div>
              {pinError && <p className="text-xs text-destructive">{pinError}</p>}
              <Button type="submit" className="w-full">
                เข้าสู่หน้าควบคุม
              </Button>
              <Link
                href="/"
                className="text-xs text-center text-muted-foreground hover:text-foreground"
              >
                กลับหน้าผู้เล่น
              </Link>
            </form>
          </CardContent>
        </Card>
      </div>
    );
  }

  const openRoundIds = activeRounds
    .filter((r) => r.status === "open")
    .map((r) => r.id);
  const settleableRounds = activeRounds.filter(
    (r) => r.status === "open" || r.status === "locked"
  );
  const currentSetNumber = activeRounds[0]?.setNumber ?? null;

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <span className="font-bold tracking-tight">Hamster Hub Admin</span>
          <Badge variant={store.mode === "supabase" ? "success" : "gold"}>
            {store.mode === "supabase" ? "Supabase Realtime" : "Local Multi-Tab Demo"}
          </Badge>
        </div>

        <div className="flex items-center gap-2">
          <Link href="/" className="text-xs font-bold text-muted-foreground hover:text-foreground px-2 py-1">
            Arena (/)
          </Link>
          <Link href="/leaderboard" className="text-xs font-bold text-muted-foreground hover:text-foreground px-2 py-1">
            Leaderboard
          </Link>
          <Link href="/stage" className="text-xs font-bold text-muted-foreground hover:text-foreground px-2 py-1">
            Stage (/stage)
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-6xl p-4 sm:p-6 flex flex-col gap-6">
        <RewardsAdmin store={store} snapshot={snapshot} />
        <TrackAdmin store={store} snapshot={snapshot} />
        {statusMsg && (
          <div className="rounded-md border border-primary/40 bg-primary/10 px-4 py-2 text-sm font-medium text-primary">
            {statusMsg}
          </div>
        )}

        {/* Top Row: Set-Based Control + Team Setup & Export */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <Card className="lg:col-span-7">
            <CardHeader>
              <CardTitle>ควบคุม Set การพรีเซนต์ (เปิดพร้อมกันทั้ง {TRACKS.length} สาย)</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              {activeRounds.length > 0 ? (
                <div className="rounded-md border border-border bg-background p-4 flex flex-col gap-4">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div>
                      <div className="text-xs text-muted-foreground">Set ที่กำลังแข่ง</div>
                      <div className="text-lg font-black">
                        SET #{currentSetNumber} ({activeRounds.length} สาย)
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {openRoundIds.length > 0 && (
                        <>
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => store.lockSet(openRoundIds)}
                          >
                            <Lock className="h-3.5 w-3.5" />
                            ปิดรับแทงทั้ง Set
                          </Button>
                          <Button
                            size="sm"
                            variant="destructive"
                            disabled={countdownSecondsLeft !== null}
                            onClick={() => {
                              const setKey = `set_${currentSetNumber}`;
                              store.broadcastLockCountdown(setKey, 10);
                              if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
                              lockTimerRef.current = setTimeout(() => {
                                lockTimerRef.current = null;
                                store.lockSet(openRoundIds);
                              }, 10000);
                              flashStatus("เริ่มนับถอยหลัง 10 วิ ปิดรับแทงทั้ง Set!");
                            }}
                          >
                            <Timer className="h-3.5 w-3.5" />
                            {countdownSecondsLeft !== null
                              ? `ปิดใน ${countdownSecondsLeft}s`
                              : "ปิดทั้ง Set ใน 10 วิ!"}
                          </Button>
                        </>
                      )}
                    </div>
                  </div>

                  {/* 4-Track Score Entry Rows */}
                  <div className="flex flex-col gap-2">
                    {activeRounds.map((round) => {
                      const team = teamById.get(round.teamId);
                      if (!team) return null;
                      const track = TRACK_MAP[team.trackId];
                      const scoreVal = scoresByRound[round.id] ?? 85;
                      const canSettle =
                        round.status === "open" || round.status === "locked";

                      return (
                        <div
                          key={round.id}
                          className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2 flex-wrap"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <img
                              src={track.logo}
                              alt={track.name}
                              className="h-7 w-7 rounded object-contain shrink-0"
                            />
                            <div className="min-w-0">
                              <div className="text-sm font-bold truncate">
                                {team.name}
                              </div>
                              <div className="text-[11px] text-muted-foreground">
                                {track.name}
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <Badge
                              variant={
                                round.status === "open"
                                  ? "success"
                                  : round.status === "settled"
                                    ? "default"
                                    : "gold"
                              }
                            >
                              {round.status}
                            </Badge>

                            {canSettle ? (
                              <>
                                <Input
                                  type="number"
                                  min={1}
                                  max={100}
                                  value={scoreVal}
                                  onChange={(e) =>
                                    setScoresByRound((prev) => ({
                                      ...prev,
                                      [round.id]: Math.max(
                                        1,
                                        Math.min(100, Number(e.target.value) || 1)
                                      ),
                                    }))
                                  }
                                  className="w-20 h-8 text-center font-bold tabular-nums"
                                  aria-label={`คะแนน ${team.name}`}
                                />
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={async () => {
                                    await store.revealAndSettleRound(
                                      round.id,
                                      scoreVal
                                    );
                                    flashStatus(`เฉลย ${team.name}: ${scoreVal} คะแนน`);
                                  }}
                                >
                                  เฉลย
                                </Button>
                              </>
                            ) : (
                              <span className="font-black text-primary tabular-nums min-w-[3ch] text-right">
                                {round.actualScore ?? "-"}
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {settleableRounds.length > 0 && (
                    <Button
                      size="lg"
                      className="w-full"
                      onClick={async () => {
                        const entries = settleableRounds.map((r) => ({
                          roundId: r.id,
                          judgeScore: scoresByRound[r.id] ?? 85,
                        }));
                        await store.revealAndSettleSet(entries);
                        flashStatus(
                          `กำลังเฉลยทั้ง ${entries.length} สายพร้อมกัน (2.5 วิ)!`
                        );
                      }}
                    >
                      <Sparkles className="h-4 w-4" />
                      เฉลยทั้ง {settleableRounds.length} สายพร้อมกัน & จ่าย Coin
                    </Button>
                  )}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">
                  ยังไม่มี Set ที่กำลังแข่ง — กด Start Set ด้านล่างเพื่อเปิดรับแทงพร้อมกันทุกสาย
                </p>
              )}

              {/* Set Queue */}
              <div className="flex flex-col gap-2">
                <div className="text-sm font-medium">
                  คิว Set ถัดไป ({teamSets.length} Set รอพรีเซนต์)
                </div>
                <div className="flex flex-col gap-2.5 max-h-72 overflow-y-auto pr-1">
                  {teamSets.map((setItem) => {
                    const teamIds = enabledTracks.map((t) => setItem.teams[t.id]?.id).filter(
                      Boolean
                    ) as string[];

                    return (
                      <div
                        key={setItem.setNumber}
                        className="rounded-lg border border-border bg-background p-3 flex flex-col gap-2.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-sm font-black text-primary">
                            SET #{setItem.setNumber} ({teamIds.length}/{enabledTracks.length} สาย)
                          </span>
                          <Button
                            size="sm"
                            disabled={actionBusy}
                            onClick={() => runAdminAction(async () => {
                              await store.openSet(teamIds, setItem.setNumber);
                              flashStatus(
                                `เปิดรับแทง SET #${setItem.setNumber} ทั้ง ${teamIds.length} สายแล้ว!`
                              );
                            })}
                          >
                            <Play className="h-3.5 w-3.5" />
                            Start Set #{setItem.setNumber}
                          </Button>
                          <Button size="sm" variant="destructive" disabled={actionBusy || snapshot.rounds.some((round) => teamIds.includes(round.teamId))}
                            onClick={() => runAdminAction(async () => {
                              const names = teamIds.map((id) => teamById.get(id)?.name).join("\n");
                              if (!window.confirm(`ลบ SET #${setItem.setNumber} และทีมต่อไปนี้?\n${names}\nลบแล้วกู้คืนไม่ได้`)) return;
                              await store.deleteQueuedSet(teamIds);
                              flashStatus(`ลบ SET #${setItem.setNumber} แล้ว`);
                            })}>
                            ลบ Set
                          </Button>
                        </div>

                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          {enabledTracks.map((tr) => {
                            const tm = setItem.teams[tr.id];
                            return (
                              <div
                                key={tr.id}
                                className="rounded border border-border bg-card px-2 py-1.5 flex items-center gap-1.5 min-w-0"
                              >
                                <img
                                  src={tr.logo}
                                  alt={tr.name}
                                  className="h-5 w-5 rounded object-contain shrink-0"
                                />
                                <span className="text-xs font-semibold truncate">
                                  {tm ? tm.name : "-"}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Team Setup & Export for พี่ pat */}
          <Card className="lg:col-span-5">
            <CardHeader>
              <CardTitle>จัดการทีม & ส่งต่อพี่ pat</CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-4">
              <form onSubmit={handleAddTeam} className="flex flex-col gap-2">
                <label htmlFor="team-name" className="text-xs font-medium text-muted-foreground">
                  เพิ่มทีมใหม่
                </label>
                <div className="flex gap-2">
                  <Input
                    id="team-name"
                    placeholder="ชื่อทีม..."
                    value={newTeamName}
                    onChange={(e) => setNewTeamName(e.target.value)}
                  />
                  <select
                    value={newTeamTrack}
                    onChange={(e) => setNewTeamTrack(e.target.value as TrackId)}
                    className="h-10 rounded-md border border-border bg-background px-2 text-sm"
                    aria-label="สายของทีม"
                  >
                    {enabledTracks.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))}
                  </select>
                  <Button type="submit" variant="secondary">
                    เพิ่ม
                  </Button>
                </div>
              </form>

              <div className="flex flex-col gap-1.5 border-t border-border pt-3">
                <label htmlFor="bulk-teams" className="text-xs font-medium text-muted-foreground">
                  วางรายชื่อหลายทีมทีเดียว (บรรทัดละทีม: ชื่อทีม, สาย)
                </label>
                <textarea
                  id="bulk-teams"
                  rows={3}
                  placeholder={"Team Alpha, Unity 3D\nTeam Beta, WebApp\nTeam Gamma, Roblox"}
                  value={bulkText}
                  onChange={(e) => setBulkText(e.target.value)}
                  className="w-full rounded-lg border-2 border-[#0b0d14] bg-background p-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={!bulkText.trim()}
                  onClick={handleBulkImport}
                >
                  นำเข้าทั้งหมด
                </Button>
              </div>

              <Button
                variant="outline"
                disabled={actionBusy}
                onClick={() => runAdminAction(async () => {
                  await store.loadSampleTeams();
                  flashStatus("โหลดทีมตัวอย่าง 18 ทีมเรียบร้อย");
                })}
              >
                โหลดทีมตัวอย่าง 18 ทีม (สำหรับทดสอบ Top 15)
              </Button>

              <div className="border-t border-border pt-4 flex flex-col gap-2">
                <div className="text-xs font-medium text-muted-foreground">
                  Export Leaderboard วางบูธ HamVillage (ส่งพี่ pat)
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <Button variant="default" onClick={handleDownloadCsv}>
                    <Download className="h-4 w-4" />
                    Download CSV
                  </Button>
                  <Button variant="secondary" onClick={handleCopySummary}>
                    <Copy className="h-4 w-4" />
                    Copy Top 15
                  </Button>
                </div>
              </div>

              <div className="border-t border-border pt-4 space-y-3">
                <Button variant="outline" size="sm" className="w-full" disabled={actionBusy}
                  onClick={() => runAdminAction(async () => {
                    if (!window.confirm("ล้างทีมทั้งหมด รวมทีมที่แข่งแล้ว คะแนน Leaderboard รอบแข่ง และประวัติเดิมพัน? ผู้เล่น เหรียญ และตั๋วของผู้เล่นจะยังอยู่ ลบแล้วกู้คืนไม่ได้")) return;
                    await store.resetTeamQueue();
                    if (lockTimerRef.current) clearTimeout(lockTimerRef.current);
                    lockTimerRef.current = null;
                    flashStatus("รีเซ็ตคิวทีมแล้ว ผู้เล่นและเหรียญยังอยู่ครบ");
                  })}>
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset ทีมทั้งหมดรวมที่แข่งแล้ว (เก็บผู้เล่นและเหรียญ)
                </Button>
                <Button
                  variant="destructive"
                  size="sm"
                  className="w-full"
                  onClick={async () => {
                    if (window.confirm("ล้างข้อมูลทีม ผู้เล่น และรอบทั้งหมด?")) {
                      await store.resetEvent();
                      flashStatus("รีเซ็ตข้อมูลทั้งหมดแล้ว");
                    }
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Reset Event ทั้งหมด
                </Button>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Live Leaderboards Preview */}
        <LeaderboardTabs teams={snapshot.teams} players={snapshot.players} />
        <JudgeScoreAdmin store={store} snapshot={snapshot} />
      </main>
    </div>
  );
}
