"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import { QRCodeSVG } from "qrcode.react";
import { Flame, Timer, Trophy, Users, Volume2, VolumeX } from "lucide-react";
import { CrowdPromenade } from "@/components/race/CrowdPromenade";
import { HamsterRaceTrack } from "@/components/race/HamsterRaceTrack";
import { LiveTicker } from "@/components/race/LiveTicker";
import { TensionRevealOverlay } from "@/components/race/TensionRevealOverlay";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { calculateTrackPositions, rankGamblers } from "@/lib/game-engine";
import {
  isSoundMuted,
  playTickSound,
  playUiSnap,
  toggleSoundMuted,
} from "@/lib/sound";
import { useGameStore } from "@/lib/store";

const LeaderboardTabs = dynamic(
  () =>
    import("@/components/leaderboard/LeaderboardTabs").then(
      (m) => m.LeaderboardTabs
    ),
  { ssr: false }
);

export default function StagePage() {
  const {
    snapshot,
    cheers,
    crowdMap,
    countdownSecondsLeft,
    activeRound,
    activeRounds,
    activeTeam,
    activeTeamsByTrack,
  } = useGameStore();
  const [soundEnabled, setSoundEnabled] = React.useState(true);
  const [showLeaderboard, setShowLeaderboard] = React.useState(false);
  const [joinUrl, setJoinUrl] = React.useState("https://hamsterhub.vercel.app");

  React.useEffect(() => {
    if (countdownSecondsLeft !== null && soundEnabled) {
      playTickSound();
    }
  }, [countdownSecondsLeft, soundEnabled]);

  React.useEffect(() => {
    setSoundEnabled(!isSoundMuted());
    if (typeof window !== "undefined") {
      setJoinUrl(window.location.origin);
    }
  }, []);

  const positions = React.useMemo(
    () =>
      calculateTrackPositions(
        snapshot.teams,
        snapshot.players,
        snapshot.rounds,
        snapshot.bets
      ),
    [snapshot.teams, snapshot.players, snapshot.rounds, snapshot.bets]
  );

  const hotStreakers = React.useMemo(
    () => rankGamblers(snapshot.players).filter((p) => p.streak >= 2).slice(0, 5),
    [snapshot.players]
  );

  const activeRoundIds = React.useMemo(
    () => new Set(activeRounds.map((r) => r.id)),
    [activeRounds]
  );
  const roundBetCount = React.useMemo(
    () => snapshot.bets.filter((b) => activeRoundIds.has(b.roundId)).length,
    [snapshot.bets, activeRoundIds]
  );

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      {/* Stage Broadcast Header */}
      <header className="border-b-2 border-[#0b0d14] bg-card px-6 py-3 flex items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <Link
            href="/"
            className="arcade-skew bg-primary text-primary-foreground px-3 py-1 rounded-md border-2 border-[#0b0d14] shadow-[2px_2px_0px_#0b0d14]"
          >
            <span className="arcade-unskew inline-block text-base font-black tracking-tight">
              HAMSTER HUB LIVE
            </span>
          </Link>

          {activeRounds.length > 0 ? (
            <div className="flex items-center gap-2 min-w-0">
              <Badge variant="gold" className="text-sm px-3 py-1">
                SET #{activeRounds[0].setNumber} LIVE · {activeRounds.length} สาย
              </Badge>
              <Badge variant="outline" className="tabular-nums">
                {roundBetCount} โพย Set นี้
              </Badge>
              {countdownSecondsLeft !== null && (
                <Badge
                  key={countdownSecondsLeft}
                  variant="destructive"
                  className="animate-combo-slam text-sm px-3 py-1 tabular-nums"
                >
                  <Timer className="h-3.5 w-3.5" />
                  ปิดรับแทงใน {countdownSecondsLeft}s
                </Badge>
              )}
            </div>
          ) : (
            <Badge variant="outline">รอเปิด Set ถัดไป</Badge>
          )}
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <Badge variant="default" className="tabular-nums gap-1.5 px-3 py-1">
            <Users className="h-3.5 w-3.5" />
            {snapshot.players.length} ผู้เล่น
          </Badge>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowLeaderboard((v) => !v)}
          >
            <Trophy className="h-4 w-4 text-primary" />
            {showLeaderboard ? "กลับหน้าลู่แข่ง" : "ดู Leaderboard Top 15"}
          </Button>

          <Button
            variant="outline"
            size="icon"
            sound={false}
            aria-label={soundEnabled ? "ปิดเสียง" : "เปิดเสียง"}
            aria-pressed={!soundEnabled}
            onClick={() => {
              const nextMuted = toggleSoundMuted();
              setSoundEnabled(!nextMuted);
              if (!nextMuted) playUiSnap();
            }}
          >
            {soundEnabled ? (
              <Volume2 className="h-4 w-4 text-primary" />
            ) : (
              <VolumeX className="h-4 w-4" />
            )}
          </Button>
        </div>
      </header>

      {/* Main Stage Arena */}
      <main className="flex-1 mx-auto w-full max-w-7xl p-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-9 flex flex-col gap-4">
          {showLeaderboard ? (
            <LeaderboardTabs teams={snapshot.teams} players={snapshot.players} />
          ) : (
            <div>
              <HamsterRaceTrack
                positions={positions}
                disabledTrackIds={snapshot.disabledTrackIds}
                cheers={cheers}
                variant="stage"
                activeTrackId={activeTeam?.trackId ?? null}
                activeTeamsByTrack={activeTeamsByTrack}
                activeRounds={activeRounds}
                roundStatus={activeRound?.status ?? null}
                winningTeamName={activeTeam?.name ?? null}
              />
              <CrowdPromenade
                crowdMap={crowdMap}
                currentPlayer={null}
                isStage={true}
                soundEnabled={soundEnabled}
              />
              <div className="flex flex-wrap gap-2 py-3" aria-label="Presenting team coins">
                {Object.values(activeTeamsByTrack).map((team) => team && (
                  <Badge key={team.id} className="tabular-nums">{team.name} · {team.coins ?? 0} coins</Badge>
                ))}
              </div>
              <LiveTicker
                teams={snapshot.teams}
                players={snapshot.players}
                rounds={snapshot.rounds}
                bets={snapshot.bets}
                cheers={cheers}
                activeTeam={activeTeam}
                activeRound={activeRound}
                positions={positions}
              />
            </div>
          )}

          {/* Hot Streak Ticker */}
          <div className="rounded-xl border-2 border-[#0b0d14] bg-card px-4 py-3 shadow-[3px_3px_0px_#0b0d14] flex items-center gap-3 overflow-x-auto">
            <span className="inline-flex items-center gap-1.5 text-xs font-black text-primary shrink-0">
              <Flame className="h-4 w-4" />
              HOT STREAK:
            </span>
            {hotStreakers.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                ยังไม่มีผู้เล่นติดคอมโบ — ทายแม่น 2 รอบติดรับป้ายไฟทันที!
              </span>
            ) : (
              <div className="flex items-center gap-3">
                {hotStreakers.map((p) => (
                  <Badge key={p.id} variant="gold" className="tabular-nums">
                    <Flame className="h-3 w-3" />
                    {p.nickname} x{p.streak} ({p.coins} Coin)
                  </Badge>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Corner QR Join Card */}
        <aside className="lg:col-span-3 rounded-xl border-2 border-[#0b0d14] bg-card p-5 shadow-[4px_4px_0px_#0b0d14] flex flex-col items-center text-center gap-3">
          <div className="arcade-skew bg-primary text-primary-foreground px-3 py-0.5 rounded border border-[#0b0d14]">
            <span className="arcade-unskew inline-block text-xs font-black">
              SCAN TO JOIN
            </span>
          </div>
          <div className="rounded-lg border-2 border-[#0b0d14] bg-white p-3">
            <QRCodeSVG value={joinUrl} size={160} />
          </div>
          <p className="text-xs text-muted-foreground break-all">{joinUrl}</p>
          <div className="w-full border-t border-border pt-3 text-xs text-muted-foreground">
            ทายคะแนน 1–100 • ลุ้น Jackpot!
          </div>
        </aside>
      </main>

      <TensionRevealOverlay
        rounds={activeRounds}
        teams={snapshot.teams}
        bets={snapshot.bets}
        players={snapshot.players}
        currentPlayer={null}
        soundEnabled={soundEnabled}
      />
    </div>
  );
}
