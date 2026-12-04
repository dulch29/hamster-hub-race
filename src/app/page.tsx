"use client";

import * as React from "react";
import { BailoutModal } from "@/components/betting/BailoutModal";
import { BettingPanel } from "@/components/betting/BettingPanel";
import { ArcadeNav } from "@/components/layout/ArcadeNav";
import { CrowdPromenade } from "@/components/race/CrowdPromenade";
import { HamsterRaceTrack } from "@/components/race/HamsterRaceTrack";
import { HamsterSprite } from "@/components/race/HamsterSprite";
import { LiveTicker } from "@/components/race/LiveTicker";
import { TensionRevealOverlay } from "@/components/race/TensionRevealOverlay";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { calculateTrackPositions } from "@/lib/game-engine";
import { useGameStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CheerKind, TRACKS, TrackId } from "@/types/game";

export default function PlayerPage() {
  const {
    store,
    snapshot,
    cheers,
    crowdMap,
    broadcastCrowd,
    countdownSecondsLeft,
    ready,
    setPlayerId,
    currentPlayer,
    activeRound,
    activeTeam,
  } = useGameStore();

  const [nickname, setNickname] = React.useState("");
  const [selectedTrack, setSelectedTrack] = React.useState<TrackId>("unity_3d");
  const [joining, setJoining] = React.useState(false);
  const [joinError, setJoinError] = React.useState<string | null>(null);
  const [bailoutOpen, setBailoutOpen] = React.useState(false);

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

  const existingBet = React.useMemo(() => {
    if (!activeRound || !currentPlayer) return null;
    return (
      snapshot.bets.find(
        (b) => b.roundId === activeRound.id && b.playerId === currentPlayer.id
      ) ?? null
    );
  }, [snapshot.bets, activeRound, currentPlayer]);

  // Hype Level (0-100%) driven by live cheers & active round bets
  const roundBetsCount = activeRound
    ? snapshot.bets.filter((b) => b.roundId === activeRound.id).length
    : 0;
  const hypeLevel = Math.min(100, cheers.length * 14 + roundBetsCount * 6);
  const isOverdrive = hypeLevel >= 100;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nickname.trim()) {
      setJoinError("กรุณาใส่ชื่อเล่น");
      return;
    }
    setJoining(true);
    setJoinError(null);
    try {
      const id = await store.joinPlayer(nickname, selectedTrack);
      setPlayerId(id);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "เข้าเล่นไม่สำเร็จ");
    } finally {
      setJoining(false);
    }
  };

  const handlePlaceBet = async (predictedScore: number, wager: number) => {
    if (!activeRound || !currentPlayer) return;
    await store.placeBet(activeRound.id, currentPlayer.id, predictedScore, wager);
  };

  const handleCheer = async (kind: CheerKind) => {
    if (!currentPlayer) return;
    const targetTrack = activeTeam?.trackId ?? currentPlayer.trackId;
    await store.sendCheer(targetTrack, currentPlayer.nickname, kind);
  };

  const handleBailoutSpin = async () => {
    if (!currentPlayer) throw new Error("ไม่พบผู้เล่น");
    return store.claimBailout(currentPlayer.id, activeRound?.id ?? null);
  };

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ArcadeNav currentPlayer={currentPlayer} />

      {/* Single-Viewport 12-Column Split HUD */}
      <main className="mx-auto w-full max-w-7xl px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Left 8 Cols: Street-Marathon Track + Urban Plaza Crowd + Live Ticker */}
        <section
          className="lg:col-span-8 flex flex-col"
          aria-label="สนามแข่งแฮมสเตอร์และลานผู้ชม"
        >
          <HamsterRaceTrack
            positions={positions}
            cheers={cheers}
            variant="compact"
            activeTrackId={activeTeam?.trackId ?? null}
            roundStatus={activeRound?.status ?? null}
            winningTeamName={activeTeam?.name ?? null}
            overdrive={isOverdrive}
          />
          <CrowdPromenade
            crowdMap={crowdMap}
            currentPlayer={currentPlayer}
            onMoveSelf={broadcastCrowd}
          />
          <LiveTicker
            teams={snapshot.teams}
            players={snapshot.players}
            rounds={snapshot.rounds}
            bets={snapshot.bets}
            cheers={cheers}
            activeTeam={activeTeam}
            activeRound={activeRound}
          />
        </section>

        {/* Right 4 Cols: Sticky Betting Command Deck */}
        <aside className="lg:col-span-4 lg:sticky lg:top-[72px]" aria-label="แผงทายคะแนน">
          <BettingPanel
            player={currentPlayer}
            activeRound={activeRound}
            activeTeam={activeTeam}
            existingBet={existingBet}
            hypeLevel={hypeLevel}
            countdownSecondsLeft={countdownSecondsLeft}
            onPlaceBet={handlePlaceBet}
            onCheer={handleCheer}
            onOpenBailout={() => setBailoutOpen(true)}
          />
        </aside>
      </main>

      {/* Join Dialog (First Visit) */}
      <Dialog open={ready && !currentPlayer}>
        <DialogContent className="max-w-lg">
          <div className="zzz-chamfer inline-block bg-primary text-primary-foreground px-2.5 py-0.5 text-xs font-black italic uppercase mb-2">
            Hamster Street Derby
          </div>
          <h1 className="text-xl font-black tracking-tight mb-1">
            เข้าร่วมสนามแข่งแฮมสเตอร์
          </h1>
          <p className="text-sm text-muted-foreground mb-4">
            ตั้งชื่อเล่นและเลือกสายของคุณเพื่อสุ่ม Avatar และรับฟรี 100 Coin ทันที
          </p>

          <form onSubmit={handleJoin} className="flex flex-col gap-4">
            <div className="flex flex-col gap-1.5">
              <label htmlFor="nickname" className="text-sm font-bold">
                ชื่อเล่น
              </label>
              <Input
                id="nickname"
                placeholder="เช่น น้องแฮม, P'Beam..."
                maxLength={24}
                value={nickname}
                onChange={(e) => setNickname(e.target.value)}
                autoFocus
              />
            </div>

            <div className="flex flex-col gap-2">
              <span className="text-sm font-bold">เลือกสายของคุณ (4 สายพันธุ์)</span>
              <div className="grid grid-cols-2 gap-2.5">
                {TRACKS.map((t) => {
                  const selected = selectedTrack === t.id;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setSelectedTrack(t.id)}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border-2 p-2.5 text-left transition-transform duration-100 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring active:scale-[0.98]",
                        selected
                          ? "border-primary bg-primary/15 shadow-[3px_3px_0px_#0a0b0f]"
                          : "border-[#2e3140] bg-background hover:bg-accent shadow-[2px_2px_0px_#0a0b0f]"
                      )}
                    >
                      <img
                        src={t.logo}
                        alt={t.name}
                        className="h-9 w-9 rounded-lg object-contain shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-black truncate">{t.name}</div>
                        <div className="text-[11px] text-muted-foreground truncate">
                          {t.breed}
                        </div>
                      </div>
                      <HamsterSprite track={t} pose="idle" size="sm" />
                    </button>
                  );
                })}
              </div>
            </div>

            {joinError && <p className="text-xs text-destructive">{joinError}</p>}

            <Button type="submit" size="lg" disabled={joining}>
              {joining ? "กำลังเข้าสู่สนาม..." : "รับ 100 Coin แล้วลุยเลย!"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {/* Bailout Spin Modal */}
      <BailoutModal
        open={bailoutOpen}
        onOpenChange={setBailoutOpen}
        onSpin={handleBailoutSpin}
      />

      {/* Tension Reveal Overlay */}
      <TensionRevealOverlay
        round={activeRound}
        team={activeTeam}
        bets={snapshot.bets}
        players={snapshot.players}
        currentPlayer={currentPlayer}
        soundEnabled={false}
      />
    </div>
  );
}
