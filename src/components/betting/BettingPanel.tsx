"use client";

import * as React from "react";
import { Check, Coins, Flame, Sparkles, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { playBetLockSound, playBoostBlip } from "@/lib/sound";
import { cn } from "@/lib/utils";
import {
  Bet,
  CheerKind,
  Player,
  Round,
  Team,
  TRACK_MAP,
  TrackId,
} from "@/types/game";

const WAGER_PRESETS = [10, 25, 50];

const CHEER_SKILLS: Array<{
  kind: CheerKind;
  label: string;
  tag: string;
  accent: string;
  Icon: typeof Sparkles;
}> = [
  {
    kind: "seed",
    label: "โยนเมล็ด",
    tag: "SEED",
    accent: "#e5ff00",
    Icon: Sparkles,
  },
  {
    kind: "fire",
    label: "เชียร์ไฟลุก",
    tag: "BLAZE",
    accent: "#ff463a",
    Icon: Flame,
  },
  {
    kind: "clap",
    label: "ปรบมือ",
    tag: "HYPE",
    accent: "#06b6d4",
    Icon: Zap,
  },
];

export function BettingPanel({
  player,
  activeRounds,
  teams,
  playerBets,
  hypeLevel = 0,
  countdownSecondsLeft = null,
  onPlaceBet,
  onCheer,
  onOpenBailout,
}: {
  player: Player | null;
  activeRounds: Round[];
  teams: Team[];
  playerBets: Bet[];
  hypeLevel?: number;
  countdownSecondsLeft?: number | null;
  onPlaceBet: (
    roundId: string,
    predictedScore: number,
    wager: number
  ) => Promise<void>;
  onCheer: (trackId: TrackId, kind: CheerKind) => Promise<void>;
  onOpenBailout: () => void;
}) {
  const [selectedRoundId, setSelectedRoundId] = React.useState<string | null>(
    null
  );
  const [score, setScore] = React.useState<number>(80);
  const [bumpKey, setBumpKey] = React.useState<number>(0);
  const [wager, setWager] = React.useState<number>(25);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [cheerCooldownKey, setCheerCooldownKey] = React.useState<number>(0);
  const [cheerCooldown, setCheerCooldown] = React.useState(false);
  const [cheerCombo, setCheerCombo] = React.useState<number>(0);
  const [combatPop, setCombatPop] = React.useState<{
    id: number;
    text: string;
  } | null>(null);

  const comboResetRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  // Auto-select player's own track round or first active round when a Set opens
  React.useEffect(() => {
    if (activeRounds.length === 0) {
      setSelectedRoundId(null);
      return;
    }
    if (selectedRoundId && activeRounds.some((r) => r.id === selectedRoundId)) {
      return;
    }
    if (player) {
      const ownTrackRound = activeRounds.find((r) => {
        const tm = teams.find((t) => t.id === r.teamId);
        return tm?.trackId === player.trackId;
      });
      if (ownTrackRound) {
        setSelectedRoundId(ownTrackRound.id);
        return;
      }
    }
    setSelectedRoundId(activeRounds[0].id);
  }, [activeRounds, selectedRoundId, player, teams]);

  React.useEffect(() => {
    if (player && wager > player.coins && player.coins > 0) {
      setWager(player.coins);
    } else if (player && wager === 0 && player.coins > 0) {
      setWager(Math.min(25, player.coins));
    }
  }, [player?.coins, wager]);

  const selectedRound =
    activeRounds.find((r) => r.id === selectedRoundId) ?? activeRounds[0] ?? null;
  const selectedTeam = selectedRound
    ? teams.find((t) => t.id === selectedRound.teamId) ?? null
    : null;
  const existingBet = selectedRound
    ? playerBets.find((b) => b.roundId === selectedRound.id) ?? null
    : null;

  const updateScore = (next: number) => {
    const clamped = Math.max(1, Math.min(100, next));
    setScore(clamped);
    setBumpKey((k) => k + 1);
  };

  const showPop = (text: string) => {
    const id = Date.now();
    setCombatPop({ id, text });
    setTimeout(() => {
      setCombatPop((cur) => (cur?.id === id ? null : cur));
    }, 950);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!player || !selectedRound) return;
    setSubmitting(true);
    setError(null);
    try {
      await onPlaceBet(selectedRound.id, score, wager);
      playBetLockSound();
      showPop(`-${wager} COIN · LOCKED`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "ไม่สามารถลงเดิมพันได้");
    } finally {
      setSubmitting(false);
    }
  };

  const handleCheerClick = async (kind: CheerKind, tag: string) => {
    if (cheerCooldown) return;
    setCheerCooldown(true);
    setCheerCooldownKey((k) => k + 1);
    playBoostBlip();

    const nextCombo = cheerCombo + 1;
    setCheerCombo(nextCombo);
    if (comboResetRef.current) clearTimeout(comboResetRef.current);
    comboResetRef.current = setTimeout(() => setCheerCombo(0), 5000);

    const targetTrack = selectedTeam?.trackId ?? player?.trackId ?? "unity_3d";
    await onCheer(targetTrack, kind);
    showPop(nextCombo > 1 ? `${tag} · COMBO x${nextCombo}` : `${tag} BOOST!`);
    setTimeout(() => setCheerCooldown(false), 1200);
  };

  const isRoundOpen = selectedRound?.status === "open";
  const track = selectedTeam ? TRACK_MAP[selectedTeam.trackId] : null;
  const potentialMultiplier = player ? Math.min(8, 5 + player.streak) : 5;

  const renderCheerDeck = () => (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between text-xs">
        <span className="text-muted-foreground font-semibold">
          กดสกิลเชียร์ส่งเอฟเฟกต์ขึ้นสนามแข่ง
        </span>
        <div className="flex items-center gap-2">
          {cheerCombo > 1 && (
            <Badge
              key={cheerCombo}
              variant="gold"
              className="animate-combo-slam tabular-nums"
            >
              COMBO x{cheerCombo}
            </Badge>
          )}
          {player && player.streak > 0 && (
            <span className="inline-flex items-center gap-1 text-primary font-black">
              <Flame className="h-3.5 w-3.5" />
              x{player.streak}
            </span>
          )}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2">
        {CHEER_SKILLS.map((skill) => {
          const Icon = skill.Icon;
          return (
            <button
              key={skill.kind}
              type="button"
              disabled={cheerCooldown || !player}
              onClick={() => handleCheerClick(skill.kind, skill.tag)}
              className={cn(
                "relative min-h-[56px] rounded-lg border-2 border-[#050608] bg-secondary px-2.5 py-2 flex flex-col items-center justify-center gap-1 overflow-hidden cursor-pointer shadow-[3px_3px_0px_#050608] transition-[transform,background-color,opacity] duration-100 active:translate-x-[2px] active:translate-y-[2px] active:shadow-[1px_1px_0px_#050608] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed",
                cheerCooldown ? "opacity-75" : "hover:bg-accent"
              )}
            >
              <div className="flex items-center gap-1.5">
                <span
                  className="h-5 w-5 rounded flex items-center justify-center border border-[#050608] bg-[#090a0d]"
                  style={{ color: skill.accent }}
                >
                  <Icon className="h-3.5 w-3.5" />
                </span>
                <span className="text-[10px] font-black italic tracking-wider text-muted-foreground">
                  {skill.tag}
                </span>
              </div>
              <span className="text-xs font-black text-foreground leading-none">
                {skill.label}
              </span>

              {cheerCooldown && (
                <span
                  key={cheerCooldownKey}
                  aria-hidden="true"
                  className="animate-cooldown-wipe absolute bottom-0 inset-x-0 h-1"
                  style={{ backgroundColor: skill.accent }}
                />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );

  return (
    <Card className="relative overflow-visible">
      {combatPop && (
        <div
          key={combatPop.id}
          className="animate-pop-float pointer-events-none absolute -top-4 right-6 z-40 rounded-md border-2 border-[#050608] bg-primary px-2.5 py-1 text-xs font-black italic text-primary-foreground shadow-[3px_3px_0px_#050608]"
        >
          {combatPop.text}
        </div>
      )}

      <CardHeader className="flex-row items-center justify-between space-y-0 rounded-t-xl">
        <div className="flex items-center gap-2.5 min-w-0">
          {track && (
            <img
              src={track.logo}
              alt={track.name}
              className="h-8 w-8 rounded-lg object-contain shrink-0"
            />
          )}
          <div className="min-w-0">
            <div className="zzz-chamfer inline-block bg-primary text-primary-foreground px-2.5 py-0.5 text-[10px] font-black italic uppercase tracking-wider mb-0.5">
              {selectedRound ? `SET #${selectedRound.setNumber}` : "Command Menu"}
            </div>
            <CardTitle className="truncate">
              {selectedTeam ? selectedTeam.name : "รอสตาฟฟ์เปิด Set ถัดไป"}
            </CardTitle>
          </div>
        </div>

        {selectedRound && (
          <div className="flex items-center gap-1.5 shrink-0">
            {countdownSecondsLeft !== null && selectedRound.status === "open" && (
              <Badge
                variant={countdownSecondsLeft <= 5 ? "destructive" : "gold"}
                className="animate-combo-slam tabular-nums"
              >
                ปิดใน {countdownSecondsLeft}s
              </Badge>
            )}
            <Badge
              variant={
                selectedRound.status === "open"
                  ? "success"
                  : selectedRound.status === "locked" ||
                      selectedRound.status === "revealing"
                    ? "gold"
                    : "default"
              }
            >
              {selectedRound.status === "open"
                ? "เปิดรับแทง"
                : selectedRound.status === "locked"
                  ? "ปิดรับแทง"
                  : selectedRound.status === "revealing"
                    ? "กำลังเฉลย!"
                    : "จบรอบแล้ว"}
            </Badge>
          </div>
        )}
      </CardHeader>

      <CardContent className="flex flex-col gap-4">
        {/* 4-Track Set Switcher Bar */}
        {activeRounds.length > 0 && (
          <div className="grid grid-cols-4 gap-1.5">
            {activeRounds.map((r) => {
              const tm = teams.find((t) => t.id === r.teamId);
              if (!tm) return null;
              const tr = TRACK_MAP[tm.trackId];
              const isSelected = selectedRound?.id === r.id;
              const hasBet = playerBets.some((b) => b.roundId === r.id);

              return (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => {
                    setSelectedRoundId(r.id);
                    setError(null);
                  }}
                  className={cn(
                    "relative rounded-lg border-2 p-1.5 flex flex-col items-center gap-1 cursor-pointer transition-colors duration-100",
                    isSelected
                      ? "border-primary bg-primary/15 shadow-[2px_2px_0px_#0a0b0f]"
                      : "border-[#2e3140] bg-background hover:bg-accent"
                  )}
                >
                  <img
                    src={tr.logo}
                    alt={tr.name}
                    className="h-6 w-6 rounded object-contain"
                  />
                  <span className="text-[10px] font-black truncate w-full text-center leading-none">
                    {tm.name}
                  </span>
                  {hasBet && (
                    <span
                      title="ลงเดิมพันแล้ว"
                      className="absolute -top-1.5 -right-1.5 h-4 w-4 rounded-full bg-success text-success-foreground border border-[#0a0b0f] flex items-center justify-center"
                    >
                      <Check className="h-2.5 w-2.5" />
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        )}

        {/* Live Hype / Decibel Meter */}
        <div className="rounded-lg border-2 border-[#0a0b0f] bg-[#111217] px-3 py-2 flex flex-col gap-1.5">
          <div className="flex items-center justify-between text-[11px] font-black italic">
            <span className="text-muted-foreground">ARENA HYPE METER</span>
            <span
              className={cn(
                "tabular-nums",
                hypeLevel >= 100 ? "text-primary" : "text-foreground"
              )}
            >
              {hypeLevel >= 100 ? "OVERDRIVE 100%" : `${hypeLevel}%`}
            </span>
          </div>
          <div className="h-2 rounded-full bg-[#0a0b0f] border border-[#2e3140] overflow-hidden">
            <div
              className="h-full bg-primary transition-[width] duration-300 ease-out"
              style={{ width: `${Math.min(100, hypeLevel)}%` }}
            />
          </div>
        </div>

        {/* Bailout Banner when Coins === 0 */}
        {player && player.coins === 0 && !existingBet && (
          <div className="rounded-lg border-2 border-primary bg-primary/15 p-3.5 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
            <div>
              <p className="text-sm font-black text-primary">
                Coin หมดกระเป๋าแล้ว!
              </p>
              <p className="text-xs text-muted-foreground">
                กดรับ Supply Drop เพื่อสุ่มรับ 15-30 Coin ฟรีกลับมาเล่นต่อได้เลย
              </p>
            </div>
            <Button size="sm" onClick={onOpenBailout}>
              <Coins className="h-3.5 w-3.5" />
              ขอค่าขนมแม่
            </Button>
          </div>
        )}

        {/* Active Betting Form */}
        {isRoundOpen && !existingBet && player && player.coins > 0 && (
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div className="flex flex-col gap-2">
              <div className="flex items-end justify-between gap-2">
                <label
                  htmlFor="score-range"
                  className="text-xs font-black uppercase tracking-wide text-muted-foreground"
                >
                  ทายคะแนนกรรมการ (1-100)
                </label>
                <div className="flex items-center gap-2">
                  <span
                    key={bumpKey}
                    className="animate-score-bump text-4xl font-black italic leading-none text-primary tabular-nums"
                  >
                    {score}
                  </span>
                  <Input
                    type="number"
                    min={1}
                    max={100}
                    value={score}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) updateScore(v);
                    }}
                    className="w-16 h-8 text-center font-black text-sm tabular-nums px-1"
                    aria-label="คะแนนที่ทาย"
                  />
                </div>
              </div>

              <div className="relative h-5 rounded-md border-2 border-[#050608] bg-[#090a0d] overflow-hidden p-0.5">
                <div
                  className="h-full rounded-sm bg-primary transition-[width] duration-100 ease-out"
                  style={{ width: `${score}%` }}
                />
                <input
                  id="score-range"
                  type="range"
                  min={1}
                  max={100}
                  value={score}
                  onChange={(e) => updateScore(Number(e.target.value))}
                  className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                />
              </div>

              <div className="grid grid-cols-4 gap-2">
                {[-5, -1, 1, 5].map((delta) => (
                  <Button
                    key={delta}
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => updateScore(score + delta)}
                    className="tabular-nums"
                  >
                    {delta > 0 ? `+${delta}` : delta}
                  </Button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-center justify-between text-sm">
                <span className="font-black">ลงเดิมพัน (Coin)</span>
                <span className="text-xs font-bold text-primary tabular-nums">
                  Jackpot เป๊ะ: +{wager * potentialMultiplier} Coin ({potentialMultiplier}x)
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {WAGER_PRESETS.map((preset) => (
                  <Button
                    key={preset}
                    type="button"
                    variant={wager === preset ? "default" : "outline"}
                    size="sm"
                    disabled={player.coins < preset}
                    onClick={() => setWager(preset)}
                    className="tabular-nums"
                  >
                    {preset}
                  </Button>
                ))}
                <Button
                  type="button"
                  variant={wager === player.coins ? "default" : "outline"}
                  size="sm"
                  onClick={() => setWager(player.coins)}
                  className="tabular-nums"
                >
                  ALL-IN
                </Button>
              </div>
            </div>

            {error && <p className="text-xs text-destructive">{error}</p>}

            <Button type="submit" size="lg" disabled={submitting || wager <= 0}>
              {submitting
                ? "กำลังส่งโพย..."
                : `LOCK IN ${wager} COIN @ ${score} คะแนน`}
            </Button>

            <p className="text-[11px] text-muted-foreground text-center">
              ถูกเป๊ะ Jackpot {potentialMultiplier}x • ผิด 1 คืน 60% • ผิด 2 คืน 25% • เกิน 2 เสียรอบนี้
            </p>
          </form>
        )}

        {/* Locked Bet Summary + ZZZ Cheer Skill Cards */}
        {(existingBet || (selectedRound && !isRoundOpen)) && (
          <div className="flex flex-col gap-3">
            {existingBet && (
              <div className="rounded-lg border-2 border-[#050608] bg-background p-3 flex items-center justify-between gap-2 shadow-[2px_2px_0px_#050608]">
                <div>
                  <div className="text-xs text-muted-foreground">โพยของคุณสายนี้</div>
                  <div className="text-base font-black tabular-nums">
                    ทาย {existingBet.predictedScore} คะแนน • ลง {existingBet.wager} Coin
                  </div>
                </div>
                {existingBet.tier ? (
                  <Badge
                    variant={
                      existingBet.tier === "jackpot"
                        ? "gold"
                        : existingBet.tier === "miss"
                          ? "destructive"
                          : "success"
                    }
                  >
                    {existingBet.tier === "jackpot"
                      ? `JACKPOT +${existingBet.payout}`
                      : existingBet.tier === "miss"
                        ? "เสียรอบนี้"
                        : `คืน +${existingBet.payout}`}
                  </Badge>
                ) : (
                  <Badge variant="outline">รอลุ้นผล</Badge>
                )}
              </div>
            )}

            {renderCheerDeck()}
          </div>
        )}

        {/* Idle State Cheer */}
        {!selectedRound && player && (
          <div className="flex flex-col gap-3">
            <div className="rounded-lg border-2 border-[#0a0b0f] bg-background p-3 text-center text-sm text-muted-foreground">
              เตรียม Coin ให้พร้อม : รอสตาฟฟ์เปิด Set แรก!
            </div>
            {renderCheerDeck()}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
