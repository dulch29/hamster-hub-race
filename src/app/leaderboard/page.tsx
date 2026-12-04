"use client";

import * as React from "react";
import Link from "next/link";
import { ArrowLeft, Trophy } from "lucide-react";
import { ArcadeNav } from "@/components/layout/ArcadeNav";
import { LeaderboardTabs } from "@/components/leaderboard/LeaderboardTabs";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { rankOfficialTeams } from "@/lib/game-engine";
import { useGameStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { TRACK_MAP } from "@/types/game";

export default function LeaderboardPage() {
  const { snapshot, currentPlayer } = useGameStore();

  const top3 = React.useMemo(
    () => rankOfficialTeams(snapshot.teams).filter((t) => t.rank !== null).slice(0, 3),
    [snapshot.teams]
  );

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ArcadeNav currentPlayer={currentPlayer} />

      <main className="mx-auto w-full max-w-5xl px-4 py-6 flex flex-col gap-6">
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <div className="arcade-skew inline-block bg-primary text-primary-foreground px-3 py-0.5 rounded border-2 border-[#0b0d14] shadow-[2px_2px_0px_#0b0d14] mb-1.5">
              <span className="arcade-unskew inline-block text-xs font-black uppercase">
                HamVillage Qualifiers
              </span>
            </div>
            <h1 className="text-2xl font-black tracking-tight flex items-center gap-2">
              <Trophy className="h-6 w-6 text-primary" />
              <span>Leaderboard & Top 15 Free Ticket</span>
            </h1>
          </div>

          <Link href="/">
            <Button variant="outline" size="sm">
              <ArrowLeft className="h-4 w-4" />
              กลับไปลู่แข่ง
            </Button>
          </Link>
        </div>

        {/* Arcade Podium (Top 3 Scored Teams) */}
        {top3.length > 0 && (
          <section
            aria-label="Top 3 Podium"
            className="grid grid-cols-1 sm:grid-cols-3 gap-4"
          >
            {top3.map((team) => {
              const track = TRACK_MAP[team.trackId];
              const isFirst = team.rank === 1;
              return (
                <div
                  key={team.id}
                  className={cn(
                    "rounded-xl border-2 border-[#0b0d14] p-4 shadow-[4px_4px_0px_#0b0d14] flex flex-col gap-2 arcade-halftone",
                    isFirst ? "bg-primary/15 border-primary" : "bg-card"
                  )}
                >
                  <div className="flex items-center justify-between">
                    <Badge variant={isFirst ? "gold" : "default"}>
                      {team.rank === 1 ? "1st PLACE" : team.rank === 2 ? "2nd PLACE" : "3rd PLACE"}
                    </Badge>
                    <span className="text-2xl font-black tabular-nums text-primary">
                      {team.judgeScore}
                    </span>
                  </div>
                  <div className="flex items-center gap-2.5 mt-1">
                    <img
                      src={track.logo}
                      alt={track.name}
                      className="h-9 w-9 rounded-md border-2 border-[#0b0d14] object-cover shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="font-bold text-base truncate">{team.name}</div>
                      <div className="text-xs text-muted-foreground">{track.name}</div>
                    </div>
                  </div>
                </div>
              );
            })}
          </section>
        )}

        <LeaderboardTabs
          teams={snapshot.teams}
          players={snapshot.players}
          currentPlayerId={currentPlayer?.id}
        />
      </main>
    </div>
  );
}
