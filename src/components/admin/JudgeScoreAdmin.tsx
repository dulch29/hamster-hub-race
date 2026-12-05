"use client";

import * as React from "react";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { rankOfficialTeams } from "@/lib/game-engine";
import { GameStore } from "@/lib/store/types";
import { GameSnapshot } from "@/types/game";

export function JudgeScoreAdmin({ store, snapshot }: { store: GameStore; snapshot: GameSnapshot }) {
  const [drafts, setDrafts] = React.useState<Record<string, string>>({});
  const [query, setQuery] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const pending = React.useRef(false);
  const [message, setMessage] = React.useState("");
  const teams = rankOfficialTeams(snapshot.teams);

  async function save(teamId: string, name: string, score: number) {
    if (pending.current) return;
    if (!window.confirm(`บันทึกคะแนน ${name} เป็น ${score} คะแนน? อันดับและ Top 15 จะคำนวณใหม่ โดยไม่เปลี่ยนผลเดิมพันหรือจ่าย Coin ย้อนหลัง`)) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      await store.updateJudgeScore(teamId, score);
      setDrafts((current) => { const next = { ...current }; delete next[teamId]; return next; });
      setMessage(`บันทึกคะแนน ${name}: ${score} คะแนนแล้ว`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "บันทึกคะแนนไม่สำเร็จ");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <Card>
    <CardHeader><CardTitle>แก้คะแนนกรรมการ / อันดับ Top 15</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-xs text-muted-foreground">แก้คะแนน 1–100 เพื่อคำนวณอันดับใหม่ ไม่เปลี่ยนผลเดิมพันหรือ Coin ที่จ่ายไปแล้ว ตั๋วที่ Admin ปรับไว้ยังใช้ตามเดิม</p>
      <Input aria-label="ค้นหาทีมเพื่อแก้คะแนน" placeholder="ค้นหาทีม…" value={query} onChange={(event) => setQuery(event.target.value)} />
      {message && <p role="status" className="text-sm">{message}</p>}
      <div className="max-h-96 overflow-y-auto space-y-2">
        {teams.filter((team) => team.name.toLowerCase().includes(query.toLowerCase())).map((team) => {
          const value = drafts[team.id] ?? (team.judgeScore === null ? "" : String(team.judgeScore));
          const score = Number(value);
          const active = snapshot.rounds.some((round) => round.teamId === team.id && ["open", "locked", "revealing"].includes(round.status));
          const valid = /^\d+$/.test(value) && Number.isInteger(score) && score >= 1 && score <= 100;
          return <div key={team.id} className="flex flex-wrap items-center gap-2 rounded border border-border p-3">
            <span className="text-sm font-bold tabular-nums">{team.rank === null ? "—" : `#${team.rank}`}</span>
            <span className="min-w-24 flex-1 text-sm">{team.name}{team.isTop15 && <span className="ml-2 text-xs text-primary">Top 15</span>}</span>
            {active && <span className="text-xs text-muted-foreground">กำลังแข่ง</span>}
            <Input type="number" min={1} max={100} step={1} disabled={busy || active} aria-label={`คะแนน Leaderboard ${team.name}`} className="w-20" value={value} onChange={(event) => setDrafts((current) => ({ ...current, [team.id]: event.target.value }))} />
            <Button size="sm" disabled={busy || active || !valid || score === team.judgeScore} onClick={() => save(team.id, team.name, score)}>บันทึก</Button>
          </div>;
        })}
        {teams.length === 0 && <p className="text-sm text-muted-foreground">ยังไม่มีทีม</p>}
      </div>
    </CardContent>
  </Card>;
}
