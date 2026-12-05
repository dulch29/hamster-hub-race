"use client";

import * as React from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { TicketBadge } from "@/components/tickets/TicketBadge";
import { rankOfficialTeams } from "@/lib/game-engine";
import { MAX_BALANCE } from "@/lib/adjustments";
import { GameStore } from "@/lib/store/types";
import { AdjustTarget, CoinAdjustment, GameSnapshot, RankedTeam } from "@/types/game";

export function RewardsAdmin({ store, snapshot }: { store: GameStore; snapshot: GameSnapshot }) {
  const [kind, setKind] = React.useState("player");
  const [query, setQuery] = React.useState("");
  const [selectedId, setSelectedId] = React.useState("");
  const [amount, setAmount] = React.useState("50");
  const [reason, setReason] = React.useState("");
  const [ticketKind, setTicketKind] = React.useState("player");
  const [ticketAmounts, setTicketAmounts] = React.useState<Record<string, string>>({});
  const [history, setHistory] = React.useState<CoinAdjustment[]>([]);
  const [historyError, setHistoryError] = React.useState("");
  const [message, setMessage] = React.useState("");
  const [busy, setBusy] = React.useState(false);
  const pending = React.useRef(false);
  const [confirmTeam, setConfirmTeam] = React.useState<RankedTeam | null>(null);
  const ranked = React.useMemo(() => rankOfficialTeams(snapshot.teams), [snapshot.teams]);
  const entities = kind === "player" ? snapshot.players.map((player) => ({ id: player.id, name: player.nickname, coins: player.coins })) : snapshot.teams;
  const selected = entities.find((entity) => entity.id === selectedId);
  const validAmount = (value: string) => /^\d+$/.test(value) && Number(value) > 0 && Number(value) <= MAX_BALANCE;

  React.useEffect(() => {
    let active = true;
    const timer = setTimeout(() => {
      store.getAdminAdjustments().then((result) => {
        if (active) { setHistory(result.coinAdjustments); setHistoryError(""); }
      }).catch((error) => { if (active) setHistoryError(error.message); });
    }, 200);
    return () => { active = false; clearTimeout(timer); };
  }, [store, snapshot]);

  React.useEffect(() => {
    if (!message) return;
    const timer = setTimeout(() => setMessage(""), 4500);
    return () => clearTimeout(timer);
  }, [message]);

  async function run(action: () => Promise<string>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setMessage("");
    try {
      setMessage(await action());
      try {
        const result = await store.getAdminAdjustments();
        setHistory(result.coinAdjustments);
        setHistoryError("");
      } catch {
        setHistoryError("Reward updated, but history could not be refreshed.");
      }
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Unable to update rewards");
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  function adjustCoins(direction: number) {
    if (!selected || !validAmount(amount)) return;
    const target: AdjustTarget = kind === "player" ? { kind: "player", playerId: selected.id } : { kind: "team", teamId: selected.id };
    void run(async () => {
      const { applied } = await store.adjustCoins(target, direction * Number(amount), reason);
      return `${selected.name}: ${applied >= 0 ? "+" : ""}${applied} coins`;
    });
  }

  function overrideTeam(team: RankedTeam, override: "grant" | "revoke" | null) {
    void run(async () => {
      await store.setTeamTicketOverride(team.id, override);
      setConfirmTeam(null);
      return `${team.name}: ${override === null ? "reset to Top 15 rules" : override === "grant" ? "ticket added" : "ticket removed"}`;
    });
  }

  return (
    <section className="grid gap-6 lg:grid-cols-2" aria-label="Coins and tickets">
      {message && <div role="status" className="rounded-lg border border-border bg-card p-3 text-sm lg:col-span-2">{message}</div>}
      <Card>
        <CardHeader><CardTitle>Coin Adjust</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={kind} onValueChange={(value) => { setKind(value); setSelectedId(""); }}>
            <TabsList><TabsTrigger value="player">ผู้เล่น</TabsTrigger><TabsTrigger value="team">ทีมนำเสนอ</TabsTrigger></TabsList>
          </Tabs>
          <Input aria-label="Search coin targets" placeholder="ค้นหา…" value={query} onChange={(event) => setQuery(event.target.value)} />
          <div className="max-h-40 overflow-y-auto space-y-1">
            {entities.filter((entity) => entity.name.toLowerCase().includes(query.toLowerCase())).map((entity) => (
              <button type="button" key={entity.id} aria-pressed={selectedId === entity.id} onClick={() => setSelectedId(entity.id)} className={`flex w-full items-center justify-between gap-2 rounded border p-2 text-left text-sm ${selectedId === entity.id ? "border-primary bg-primary/10" : "border-border"}`}>
                <span className="truncate">{entity.name}</span><Badge>{entity.coins} coins</Badge>
              </button>
            ))}
            {entities.length === 0 && <p className="text-sm text-muted-foreground">ยังไม่มีผู้เล่นหรือทีม</p>}
          </div>
          {selected && <p className="text-sm">{selected.name} · {selected.coins} coins</p>}
          <label className="block text-sm">จำนวน<Input type="number" min={1} max={MAX_BALANCE} step={1} value={amount} onChange={(event) => setAmount(event.target.value)} /></label>
          <label className="block text-sm">เหตุผล (Admin only, optional)<Input maxLength={1000} value={reason} onChange={(event) => setReason(event.target.value)} /></label>
          <div className="flex justify-between gap-2">
            <Button variant="destructive" disabled={busy || !selected || !validAmount(amount)} onClick={() => adjustCoins(-1)}>Remove</Button>
            <Button disabled={busy || !selected || !validAmount(amount)} onClick={() => adjustCoins(1)}>Add</Button>
          </div>
          <div className="max-h-48 overflow-y-auto border-t border-border pt-3 text-xs space-y-2">
            <h3 className="font-bold">ประวัติ (100 ล่าสุด)</h3>
            {historyError && <p role="alert">{historyError}</p>}
            {[...history].sort((left, right) => right.createdAt.localeCompare(left.createdAt)).slice(0, 100).map((entry) => {
              const target = entry.target;
              const name = target.kind === "player" ? snapshot.players.find((player) => player.id === target.playerId)?.nickname : snapshot.teams.find((team) => team.id === target.teamId)?.name;
              return <p key={entry.id}><strong>{entry.applied >= 0 ? "+" : ""}{entry.applied}</strong> · {name ?? "Deleted target"} ({target.kind}) · {new Date(entry.createdAt).toLocaleTimeString()}{entry.reason && <span className="block text-muted-foreground">{entry.reason}</span>}</p>;
            })}
          </div>
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>Tickets</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <Tabs value={ticketKind} onValueChange={setTicketKind}>
            <TabsList><TabsTrigger value="player">ผู้เล่น</TabsTrigger><TabsTrigger value="team">ทีมนำเสนอ</TabsTrigger></TabsList>
          </Tabs>
          <div className="max-h-[32rem] space-y-3 overflow-y-auto">
            {ticketKind === "player" ? snapshot.players.map((player) => {
              const value = ticketAmounts[player.id] ?? "1";
              const adjust = (direction: number) => void run(async () => {
                const result = await store.adjustPlayerTickets(player.id, direction * Number(value));
                return `${player.nickname}: ${result.tickets} tickets`;
              });
              return <div key={player.id} className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
                <span className="min-w-20 flex-1 truncate text-sm">{player.nickname}</span>
                <span className="text-xs tabular-nums">{player.tickets} tickets</span>
                <Button size="sm" variant="outline" aria-label={`Remove tickets from ${player.nickname}`} disabled={busy || !validAmount(value)} onClick={() => adjust(-1)}>−</Button>
                <Input aria-label={`Ticket amount for ${player.nickname}`} className="w-20" type="number" min={1} max={MAX_BALANCE} step={1} value={value} onChange={(event) => setTicketAmounts((current) => ({ ...current, [player.id]: event.target.value }))} />
                <Button size="sm" aria-label={`Add tickets to ${player.nickname}`} disabled={busy || !validAmount(value)} onClick={() => adjust(1)}>+</Button>
              </div>;
            }) : ranked.map((team) => <div key={team.id} className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
              <div className="min-w-24 flex-1 text-sm"><span className="font-bold">{team.name}</span><span className="ml-2 text-muted-foreground">{team.rank ? `#${team.rank}` : "รอผล"}</span></div>
              <TicketBadge count={team.hasTicket ? 1 : 0} source={team.ticketSource ?? "admin"} celebrate={false} />
              {team.ticketOverride === "revoke" && <Badge>Admin removed</Badge>}
              {team.hasTicket ? <Button size="sm" variant="outline" disabled={busy} onClick={() => team.isTop15 ? setConfirmTeam(team) : overrideTeam(team, "revoke")}>Remove</Button> : <Button size="sm" disabled={busy} onClick={() => overrideTeam(team, "grant")}>Add</Button>}
              {team.ticketOverride !== null && <Button size="sm" variant="ghost" disabled={busy} onClick={() => overrideTeam(team, null)}>Reset</Button>}
            </div>)}
            {(ticketKind === "player" ? snapshot.players : ranked).length === 0 && <p className="text-sm text-muted-foreground">ยังไม่มีผู้เล่นหรือทีม</p>}
          </div>
        </CardContent>
      </Card>
      <Dialog open={!!confirmTeam} onOpenChange={(open) => { if (!open && !busy) setConfirmTeam(null); }}>
        <DialogContent>
          <h2 className="text-lg font-bold">Remove Top 15 ticket?</h2>
          <p className="my-4 text-sm">{confirmTeam?.name} จะไม่ได้รับตั๋วจนกว่าจะ Add หรือ Reset</p>
          <div className="flex justify-end gap-2"><Button variant="outline" disabled={busy} onClick={() => setConfirmTeam(null)}>Cancel</Button><Button variant="destructive" disabled={busy} onClick={() => confirmTeam && overrideTeam(confirmTeam, "revoke")}>Remove</Button></div>
        </DialogContent>
      </Dialog>
    </section>
  );
}
