"use client";

import * as React from "react";
import dynamic from "next/dynamic";
import { BettingPanel } from "@/components/betting/BettingPanel";
import { ArcadeNav } from "@/components/layout/ArcadeNav";
import { ZzzTransitionOverlay } from "@/components/layout/ZzzTransitionOverlay";
import { CrowdPromenade } from "@/components/race/CrowdPromenade";
import { HamsterRaceTrack } from "@/components/race/HamsterRaceTrack";
import { HamsterSprite } from "@/components/race/HamsterSprite";
import { LiveTicker } from "@/components/race/LiveTicker";
import { TensionRevealOverlay } from "@/components/race/TensionRevealOverlay";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { calculateHypeLevel } from "@/lib/betting-helpers";
import { calculateTrackPositions } from "@/lib/game-engine";
import { useGameStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { CheerKind, TRACKS, TrackId } from "@/types/game";

const BailoutModal = dynamic(
  () =>
    import("@/components/betting/BailoutModal").then((m) => m.BailoutModal),
  { ssr: false }
);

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
    activeRounds,
    activeTeam,
    activeTeamsByTrack,
  } = useGameStore();

  const [nickname, setNickname] = React.useState("");
  const [selectedTrack, setSelectedTrack] = React.useState<TrackId>("unity_3d");
  const enabledTracks = TRACKS.filter((track) => !(snapshot.disabledTrackIds ?? []).includes(track.id));
  React.useEffect(() => {
    if (enabledTracks.length && !enabledTracks.some((track) => track.id === selectedTrack)) setSelectedTrack(enabledTracks[0].id);
  }, [snapshot.disabledTrackIds, selectedTrack]);
  const [joinStatus, setJoinStatus] = React.useState<
    "idle" | "loading" | "success"
  >("idle");
  const [wipeActive, setWipeActive] = React.useState(false);
  const [warpSelfTrigger, setWarpSelfTrigger] = React.useState(0);
  const [joinError, setJoinError] = React.useState<string | null>(null);
  const [bailoutOpen, setBailoutOpen] = React.useState(false);

  const pendingPlayerIdRef = React.useRef<string | null>(null);
  const joinSuccessTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  React.useEffect(() => {
    return () => {
      if (joinSuccessTimerRef.current) clearTimeout(joinSuccessTimerRef.current);
    };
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

  const activeRoundIds = React.useMemo(
    () => new Set(activeRounds.map((r) => r.id)),
    [activeRounds]
  );

  const playerBets = React.useMemo(() => {
    if (!currentPlayer || activeRounds.length === 0) return [];
    return snapshot.bets.filter(
      (b) => b.playerId === currentPlayer.id && activeRoundIds.has(b.roundId)
    );
  }, [snapshot.bets, activeRounds.length, activeRoundIds, currentPlayer]);

  const setBetsCount = React.useMemo(
    () => snapshot.bets.filter((b) => activeRoundIds.has(b.roundId)).length,
    [snapshot.bets, activeRoundIds]
  );

  const hypeLevel = calculateHypeLevel(cheers.length, setBetsCount);
  const isOverdrive = hypeLevel >= 100;

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (joinStatus !== "idle" || wipeActive) return;
    if (!nickname.trim()) {
      setJoinError("กรุณาใส่ชื่อเล่น");
      return;
    }
    setJoinStatus("loading");
    setJoinError(null);
    try {
      const id = await store.joinPlayer(nickname, selectedTrack);
      pendingPlayerIdRef.current = id;
      setJoinStatus("success");
      if (joinSuccessTimerRef.current) clearTimeout(joinSuccessTimerRef.current);
      joinSuccessTimerRef.current = setTimeout(() => {
        joinSuccessTimerRef.current = null;
        setWipeActive(true);
      }, 220);
    } catch (err) {
      setJoinError(err instanceof Error ? err.message : "เข้าเล่นไม่สำเร็จ");
      setJoinStatus("idle");
    }
  };

  const handleWipeMidpoint = React.useCallback(() => {
    const pendingId = pendingPlayerIdRef.current;
    if (pendingId) {
      pendingPlayerIdRef.current = null;
      setPlayerId(pendingId);
    }
  }, [setPlayerId]);

  const handleWipeComplete = React.useCallback(() => {
    setWipeActive(false);
    setJoinStatus("idle");
    setWarpSelfTrigger((c) => c + 1);
  }, []);

  const handlePlaceBet = React.useCallback(
    async (roundId: string, predictedScore: number, wager: number) => {
      if (!currentPlayer) return;
      await store.placeBet(roundId, currentPlayer.id, predictedScore, wager);
    },
    [store, currentPlayer]
  );

  const handleCheer = React.useCallback(
    async (trackId: TrackId, kind: CheerKind) => {
      if (!currentPlayer) return;
      await store.sendCheer(trackId, currentPlayer.nickname, kind);
    },
    [store, currentPlayer]
  );

  const handleBailoutSpin = React.useCallback(async () => {
    if (!currentPlayer) throw new Error("ไม่พบผู้เล่น");
    return store.claimBailout(currentPlayer.id, activeRound?.id ?? null);
  }, [store, currentPlayer, activeRound?.id]);

  const handleOpenBailout = React.useCallback(() => {
    setBailoutOpen(true);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <ArcadeNav currentPlayer={currentPlayer} />

      <main className="mx-auto w-full max-w-7xl px-4 py-4 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <section
          className="lg:col-span-8 flex flex-col"
          aria-label="สนามแข่งแฮมสเตอร์และลานผู้ชม"
        >
          <HamsterRaceTrack
            positions={positions}
            disabledTrackIds={snapshot.disabledTrackIds}
            cheers={cheers}
            variant="compact"
            activeTrackId={activeTeam?.trackId ?? null}
            activeTeamsByTrack={activeTeamsByTrack}
            activeRounds={activeRounds}
            roundStatus={activeRound?.status ?? null}
            winningTeamName={activeTeam?.name ?? null}
            overdrive={isOverdrive}
          />
          <CrowdPromenade
            crowdMap={crowdMap}
            currentPlayer={currentPlayer}
            onMoveSelf={broadcastCrowd}
            warpSelfTrigger={warpSelfTrigger}
          />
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
        </section>

        <aside className="lg:col-span-4 lg:sticky lg:top-[72px]" aria-label="แผงทายคะแนน">
          <BettingPanel
            player={currentPlayer}
            activeRounds={activeRounds}
            teams={snapshot.teams}
            playerBets={playerBets}
            hypeLevel={hypeLevel}
            countdownSecondsLeft={countdownSecondsLeft}
            onPlaceBet={handlePlaceBet}
            onCheer={handleCheer}
            onOpenBailout={handleOpenBailout}
          />
        </aside>
      </main>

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
              <span className="text-sm font-bold">เลือกสายของคุณ ({enabledTracks.length} สาย)</span>
              <div className="grid grid-cols-2 gap-2.5">
                {enabledTracks.map((t) => {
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

            <Button
              type="submit"
              size="lg"
              status={joinStatus}
              loadingText="SYNCING..."
              successText="DONE"
              disabled={joinStatus !== "idle" || wipeActive}
            >
              รับ 100 Coin แล้วลุยเลย!
            </Button>
          </form>
        </DialogContent>
      </Dialog>

      {bailoutOpen && (
        <BailoutModal
          open={bailoutOpen}
          onOpenChange={setBailoutOpen}
          onSpin={handleBailoutSpin}
        />
      )}

      <TensionRevealOverlay
        rounds={activeRounds}
        teams={snapshot.teams}
        bets={snapshot.bets}
        players={snapshot.players}
        currentPlayer={currentPlayer}
        soundEnabled={false}
      />

      <ZzzTransitionOverlay
        active={wipeActive}
        label="HAMSTER HUB // ENTERING ARENA"
        onMidpoint={handleWipeMidpoint}
        onComplete={handleWipeComplete}
      />
    </div>
  );
}
