"use client";
import * as React from "react";
import { TRACKS, GameSnapshot } from "@/types/game";
import { GameStore } from "@/lib/store/types";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export function TrackAdmin({ store, snapshot }: { store: GameStore; snapshot: GameSnapshot }) {
  const [busy, setBusy] = React.useState(false);
  const pending = React.useRef(false);
  const [message, setMessage] = React.useState("");
  const disabled = snapshot.disabledTrackIds ?? [];
  return <Card>
    <CardHeader><CardTitle>Add / Remove Track</CardTitle></CardHeader>
    <CardContent className="space-y-3">
      <p className="text-xs text-muted-foreground">เปิด/ปิดสายที่มีอยู่ ข้อมูลทีม ผู้เล่น เหรียญ และตั๋วยังอยู่ เปิดกลับได้ทุกเมื่อ</p>
      {message && <p role="status" className="text-sm">{message}</p>}
      {TRACKS.map((track) => {
        const enabled = !disabled.includes(track.id);
        const active = snapshot.rounds.some((round) => snapshot.teams.some((team) => team.id === round.teamId && team.trackId === track.id) && ["open", "locked", "revealing"].includes(round.status));
        return <div key={track.id} className="flex items-center gap-3 rounded border border-border p-3">
          <img src={track.logo} alt="" className="h-8 w-8 object-contain" />
          <span className="flex-1 text-sm font-bold">{track.name}</span>
          <span className="text-xs text-muted-foreground">{enabled ? "เปิดอยู่" : "ปิดอยู่"}</span>
          <Button size="sm" variant={enabled ? "outline" : "default"} disabled={busy || (enabled && (active || TRACKS.length - disabled.length <= 1))} onClick={async () => {
            if (pending.current) return;
            if (enabled && !window.confirm(`ปิดสาย ${track.name}? ข้อมูลและเหรียญเดิมยังอยู่`)) return;
            pending.current = true;
            setBusy(true);
            try {
              await store.setTrackEnabled(track.id, !enabled);
              setMessage(`${enabled ? "ปิด" : "เปิด"}สาย ${track.name} แล้ว`);
            } catch (error) {
              setMessage(error instanceof Error ? error.message : "เปลี่ยนสถานะไม่สำเร็จ");
            } finally { pending.current = false; setBusy(false); }
          }}>{enabled ? "Remove" : "Add"}</Button>
        </div>;
      })}
    </CardContent>
  </Card>;
}
