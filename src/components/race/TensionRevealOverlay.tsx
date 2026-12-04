"use client";

import * as React from "react";
import { Sparkles, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { playJackpotChime, playTickSound } from "@/lib/sound";
import { Bet, Player, Round, Team, TRACK_MAP } from "@/types/game";
import { HamsterSprite } from "./HamsterSprite";

export function TensionRevealOverlay({
  round,
  team,
  bets,
  players,
  currentPlayer,
  soundEnabled = false,
}: {
  round: Round | null;
  team: Team | null;
  bets: Bet[];
  players: Player[];
  currentPlayer: Player | null;
  soundEnabled?: boolean;
}) {
  const [rollingScore, setRollingScore] = React.useState<number>(88);
  const [dismissedRoundId, setDismissedRoundId] = React.useState<string | null>(
    null
  );
  const prevStatusRef = React.useRef<string | null>(null);

  // Trigger slot-roll animation while round.status === 'revealing'
  React.useEffect(() => {
    if (!round) return;

    if (round.status === "revealing") {
      setDismissedRoundId(null);
      const interval = setInterval(() => {
        setRollingScore(Math.floor(Math.random() * 41) + 58);
        if (soundEnabled) playTickSound();
      }, 90);
      return () => clearInterval(interval);
    }

    if (
      round.status === "settled" &&
      prevStatusRef.current === "revealing" &&
      soundEnabled
    ) {
      playJackpotChime();
    }

    prevStatusRef.current = round.status;
  }, [round?.id, round?.status, soundEnabled]);

  // Auto-dismiss settled overlay after 6 seconds so user isn't blocked
  React.useEffect(() => {
    if (round?.status !== "settled") return;
    const timer = setTimeout(() => {
      setDismissedRoundId(round.id);
    }, 6500);
    return () => clearTimeout(timer);
  }, [round?.id, round?.status]);

  if (!round || !team) return null;
  if (round.status !== "revealing" && round.status !== "settled") return null;
  if (round.status === "settled" && dismissedRoundId === round.id) return null;

  // Only show settled modal if it was just settled recently (within 10s)
  if (round.status === "settled" && round.settledAt) {
    const ageMs = Date.now() - new Date(round.settledAt).getTime();
    if (ageMs > 10000) return null;
  }

  const isRevealing = round.status === "revealing";
  const roundBets = bets.filter((b) => b.roundId === round.id);
  const jackpotWinners = roundBets
    .filter((b) => b.tier === "jackpot")
    .map((b) => players.find((p) => p.id === b.playerId)?.nickname)
    .filter(Boolean) as string[];

  const myBet = currentPlayer
    ? roundBets.find((b) => b.playerId === currentPlayer.id)
    : undefined;

  const track = TRACK_MAP[team.trackId];

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85"
    >
      <div className="relative w-full max-w-lg rounded-lg border border-primary/50 bg-card p-6 text-center animate-jackpot-pop">
        {!isRevealing && (
          <Button
            variant="ghost"
            size="icon"
            aria-label="ปิดหน้าต่าง"
            onClick={() => setDismissedRoundId(round.id)}
            className="absolute right-3 top-3"
          >
            <X className="h-4 w-4" />
          </Button>
        )}

        <div className="flex items-center justify-center gap-2 mb-3">
          <img
            src={track.logo}
            alt={track.name}
            className="h-6 w-6 rounded border border-[#0b0d14] object-cover"
          />
          <Badge variant="outline">{track.name}</Badge>
          <span className="text-sm font-bold text-foreground">
            {team.name}
          </span>
        </div>

        <div className="flex justify-center my-2">
          <HamsterSprite
            track={track}
            pose={isRevealing ? "run" : "win"}
            size="lg"
            running={isRevealing}
          />
        </div>

        <p className="text-xs font-medium text-muted-foreground mb-2">
          {isRevealing ? "กำลังรวมคะแนนกรรมการ..." : "คะแนนจากกรรมการ"}
        </p>

        <div className="my-4 text-7xl font-bold tracking-tighter tabular-nums text-primary">
          {isRevealing ? rollingScore : round.actualScore ?? "-"}
        </div>

        {!isRevealing && (
          <div className="flex flex-col gap-3 mt-4">
            {myBet && (
              <div className="rounded-md border border-border bg-background p-3 text-sm">
                <div className="text-muted-foreground mb-1">
                  คุณทาย <span className="font-semibold text-foreground">{myBet.predictedScore}</span> (ลง {myBet.wager} Coin)
                </div>
                {myBet.tier === "jackpot" && (
                  <div className="text-base font-bold text-primary">
                    JACKPOT! รับ +{myBet.payout} Coin
                  </div>
                )}
                {myBet.tier === "near" && (
                  <div className="text-base font-semibold text-success">
                    เกือบเป๊ะ! คืน {myBet.payout} Coin (Streak +1)
                  </div>
                )}
                {myBet.tier === "close" && (
                  <div className="text-base font-medium text-foreground">
                    เฉียดนิดเดียว! คืน {myBet.payout} Coin
                  </div>
                )}
                {myBet.tier === "miss" && (
                  <div className="text-sm font-medium text-destructive">
                    ผิดเกิน 2 คะแนน — เสียรอบนี้ {myBet.wager} Coin
                  </div>
                )}
              </div>
            )}

            {jackpotWinners.length > 0 && (
              <div className="rounded-md border border-primary/40 bg-primary/10 p-3">
                <div className="flex items-center justify-center gap-1.5 text-xs font-semibold text-primary mb-1">
                  <Sparkles className="h-3.5 w-3.5" />
                  <span>JACKPOT WINNERS</span>
                </div>
                <p className="text-sm font-semibold text-foreground">
                  {jackpotWinners.join(", ")}
                </p>
              </div>
            )}

            {round.trackBonusAwarded && (
              <Badge variant="gold" className="mx-auto">
                โบนัสสาย {track.name}: +15 Coin ให้ทุกคนในสาย!
              </Badge>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
