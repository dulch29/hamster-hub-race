"use client";

import * as React from "react";
import { Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playJackpotChime, playTickSound } from "@/lib/sound";
import { Bet, Player, Round, Team, TRACK_MAP } from "@/types/game";
import { HamsterSprite } from "./HamsterSprite";

export const TensionRevealOverlay = React.memo(function TensionRevealOverlay({
  rounds,
  teams,
  bets,
  players,
  currentPlayer,
  soundEnabled = false,
}: {
  rounds: Round[];
  teams: Team[];
  bets: Bet[];
  players: Player[];
  currentPlayer: Player | null;
  soundEnabled?: boolean;
}) {
  const [rollingScore, setRollingScore] = React.useState<number>(88);
  const [dismissedKey, setDismissedKey] = React.useState<string | null>(null);
  const hadRevealingRef = React.useRef<boolean>(false);

  const revealableRounds = React.useMemo(() => {
    const now = Date.now();
    return rounds.filter((r) => {
      if (r.status === "revealing") return true;
      if (r.status === "settled" && r.settledAt) {
        return now - new Date(r.settledAt).getTime() <= 10000;
      }
      return false;
    });
  }, [rounds]);

  const isAnyRevealing = revealableRounds.some((r) => r.status === "revealing");
  const isAllSettled =
    revealableRounds.length > 0 &&
    revealableRounds.every((r) => r.status === "settled");
  const settledIds = React.useMemo(
    () => revealableRounds.map((r) => r.id).join(","),
    [revealableRounds]
  );
  const batchKey = revealableRounds.map((r) => `${r.id}:${r.status}`).join("|");

  React.useEffect(() => {
    if (isAnyRevealing) {
      hadRevealingRef.current = true;
      setDismissedKey(null);
      const interval = setInterval(() => {
        setRollingScore(Math.floor(Math.random() * 41) + 58);
        if (soundEnabled) playTickSound();
      }, 90);
      return () => clearInterval(interval);
    }

    if (isAllSettled && hadRevealingRef.current) {
      hadRevealingRef.current = false;
      if (soundEnabled) playJackpotChime();
    }
  }, [isAnyRevealing, isAllSettled, soundEnabled]);

  React.useEffect(() => {
    if (!isAllSettled || !settledIds) return;
    const timer = setTimeout(() => {
      setDismissedKey(settledIds);
    }, 7000);
    return () => clearTimeout(timer);
  }, [isAllSettled, settledIds]);

  if (revealableRounds.length === 0) return null;
  if (isAllSettled && dismissedKey === settledIds) return null;

  const roundIds = new Set(revealableRounds.map((r) => r.id));
  const setBets = bets.filter((b) => roundIds.has(b.roundId));
  const jackpotWinners = Array.from(
    new Set(
      setBets
        .filter((b) => b.tier === "jackpot")
        .map((b) => players.find((p) => p.id === b.playerId)?.nickname)
        .filter(Boolean) as string[]
    )
  );

  const myBets = currentPlayer
    ? setBets.filter((b) => b.playerId === currentPlayer.id)
    : [];
  const totalMyPayout = myBets.reduce((sum, b) => sum + (b.payout ?? 0), 0);
  const totalMyWager = myBets.reduce((sum, b) => sum + b.wager, 0);

  return (
    <div
      key={batchKey}
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85"
    >
      <div className="relative w-full max-w-2xl rounded-xl border-2 border-primary bg-card p-6 text-center shadow-[6px_6px_0px_#0a0b0f] animate-jackpot-pop">
        {!isAnyRevealing && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="ปิดหน้าต่าง"
            onClick={() => setDismissedKey(settledIds)}
            className="absolute right-3 top-3"
          >
            <X className="h-4 w-4" />
          </Button>
        )}

        <div className="zzz-chamfer inline-block bg-primary text-primary-foreground px-3 py-0.5 text-xs font-black italic uppercase mb-2">
          {isAnyRevealing
            ? `SET #${revealableRounds[0].setNumber} · กำลังเฉลยคะแนนกรรมการ`
            : `SET #${revealableRounds[0].setNumber} · ผลคะแนนจากกรรมการ`}
        </div>

        <div
          className={
            revealableRounds.length > 1
              ? "grid grid-cols-1 sm:grid-cols-2 gap-3 my-4"
              : "my-4 max-w-sm mx-auto"
          }
        >
          {revealableRounds.map((round, idx) => {
            const team = teams.find((t) => t.id === round.teamId);
            if (!team) return null;
            const track = TRACK_MAP[team.trackId];
            const revealing = round.status === "revealing";
            const displayScore = revealing
              ? ((rollingScore + idx * 7) % 41) + 58
              : round.actualScore ?? "-";

            return (
              <div
                key={round.id}
                className="rounded-lg border-2 border-[#0a0b0f] bg-background p-3 flex items-center justify-between gap-3 text-left"
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <HamsterSprite
                    track={track}
                    pose={revealing ? "run" : "win"}
                    size="sm"
                    running={revealing}
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-muted-foreground">
                      {track.name}
                    </div>
                    <div className="text-sm font-black truncate">{team.name}</div>
                  </div>
                </div>

                <div className="text-4xl font-black italic tracking-tighter tabular-nums text-primary shrink-0">
                  {displayScore}
                </div>
              </div>
            );
          })}
        </div>

        {!isAnyRevealing && (
          <div className="flex flex-col gap-3 mt-2">
            {myBets.length > 0 && (
              <div className="rounded-lg border-2 border-[#0a0b0f] bg-background p-3 text-sm">
                <div className="text-muted-foreground mb-1">
                  ผลรวมโพยของคุณใน Set นี้ ({myBets.length} สาย · ลงไป {totalMyWager} Coin)
                </div>
                <div
                  className={
                    totalMyPayout > 0
                      ? "text-lg font-black text-primary"
                      : "text-sm font-bold text-destructive"
                  }
                >
                  {totalMyPayout > 0
                    ? `รับรวม +${totalMyPayout} Coin!`
                    : "รอบนี้ยังไม่ได้คืน สู้ใหม่ Set หน้า!"}
                </div>
              </div>
            )}

            {jackpotWinners.length > 0 && (
              <div className="rounded-lg border-2 border-primary/50 bg-primary/10 p-3">
                <div className="flex items-center justify-center gap-1.5 text-xs font-black text-primary mb-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>JACKPOT WINNERS</span>
                </div>
                <p className="text-sm font-bold text-foreground">
                  {jackpotWinners.join(", ")}
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
});
