"use client";

import { TicketBadge } from "@/components/tickets/TicketBadge";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Coins,
  Flame,
  Gamepad2,
  Monitor,
  Pencil,
  Shield,
  Trophy,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { isSoundMuted, playUiSnap, toggleSoundMuted } from "@/lib/sound";
import { getGameStore } from "@/lib/store";
import { cn } from "@/lib/utils";
import { Player, TRACK_MAP } from "@/types/game";

const PRIMARY_TABS = [
  { href: "/", label: "Arena", icon: Gamepad2 },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

export const ArcadeNav = React.memo(function ArcadeNav({
  currentPlayer,
}: {
  currentPlayer?: Player | null;
}) {
  const pathname = usePathname();
  const track = currentPlayer ? TRACK_MAP[currentPlayer.trackId] : null;

  const prevPlayerRef = React.useRef<{ id: string; coins: number } | null>(null);
  const coinDeltaTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const [coinDelta, setCoinDelta] = React.useState<{
    id: number;
    diff: number;
  } | null>(null);
  const [coinBumpKey, setCoinBumpKey] = React.useState(0);

  const [muted, setMuted] = React.useState(false);
  const [editOpen, setEditOpen] = React.useState(false);
  const [editName, setEditName] = React.useState("");
  const [savingName, setSavingName] = React.useState(false);

  React.useEffect(() => {
    setMuted(isSoundMuted());
    return () => {
      if (coinDeltaTimerRef.current) clearTimeout(coinDeltaTimerRef.current);
    };
  }, []);

  React.useEffect(() => {
    if (!currentPlayer) {
      prevPlayerRef.current = null;
      return;
    }
    const prev = prevPlayerRef.current;
    if (
      prev &&
      prev.id === currentPlayer.id &&
      prev.coins !== currentPlayer.coins
    ) {
      const diff = currentPlayer.coins - prev.coins;
      const id = Date.now();
      setCoinDelta({ id, diff });
      setCoinBumpKey((k) => k + 1);
      if (coinDeltaTimerRef.current) clearTimeout(coinDeltaTimerRef.current);
      coinDeltaTimerRef.current = setTimeout(() => {
        coinDeltaTimerRef.current = null;
        setCoinDelta((cur) => (cur?.id === id ? null : cur));
      }, 1150);
    }
    prevPlayerRef.current = { id: currentPlayer.id, coins: currentPlayer.coins };
  }, [currentPlayer?.id, currentPlayer?.coins]);

  const handleToggleMute = React.useCallback(() => {
    const nextMuted = toggleSoundMuted();
    setMuted(nextMuted);
    if (!nextMuted) {
      playUiSnap();
    }
  }, []);

  const handleSaveNickname = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentPlayer || !editName.trim()) return;
    setSavingName(true);
    try {
      await getGameStore().updateNickname(currentPlayer.id, editName);
      setEditOpen(false);
    } finally {
      setSavingName(false);
    }
  };

  return (
    <>
      <header className="sticky top-0 z-30 border-b-2 border-[#2b3040] bg-[#090a0d] shadow-[0_4px_0_#050608] zzz-stripes">
        <div className="mx-auto max-w-6xl px-4 min-h-14 flex flex-wrap items-center justify-between gap-2 py-2 lg:h-14 lg:flex-nowrap lg:gap-3 lg:py-0">
          {/* Brand + Primary Player Tabs */}
          <div className="flex w-full items-center justify-between gap-2 min-w-0 lg:w-auto lg:gap-3">
            <Link
              href="/"
              onClick={() => playUiSnap()}
              className="zzz-chamfer bg-primary text-primary-foreground px-3.5 py-1 shrink-0 active:translate-y-[1px] transition-transform duration-100"
            >
              <span className="inline-block font-black italic tracking-tight text-sm uppercase">
                HAMSTER HUB
              </span>
            </Link>

            <nav className="flex items-center gap-1.5">
              {PRIMARY_TABS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-label={item.label}
                    onClick={() => playUiSnap()}
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-black transition-[transform,background-color,border-color] duration-100 whitespace-nowrap border-2 active:translate-y-[1px]",
                      active
                        ? "bg-secondary text-primary border-[#050608] shadow-[2px_2px_0px_#050608]"
                        : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent"
                    )}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden min-[380px]:inline">{item.label}</span>
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right: RPG Player Wallet + Edit Nickname + Animated Coin Delta + Mute */}
          <div className="flex w-full flex-wrap items-center justify-end gap-2 lg:w-auto lg:flex-nowrap lg:shrink-0">
            {currentPlayer && (
              <>
                {track && (
                  <button
                    type="button"
                    title="แก้ไขชื่อเล่น"
                    onClick={() => {
                      playUiSnap();
                      setEditName(currentPlayer.nickname);
                      setEditOpen(true);
                    }}
                    className="hidden sm:flex items-center gap-1.5 rounded-md border-2 border-[#050608] bg-background hover:bg-accent px-2 py-0.5 text-xs font-black shadow-[2px_2px_0px_#050608] cursor-pointer transition-colors"
                  >
                    <img
                      src={track.logo}
                      alt={track.name}
                      className="h-5 w-5 rounded object-contain"
                    />
                    <span className="max-w-[90px] truncate">
                      {currentPlayer.nickname}
                    </span>
                    <Pencil className="h-3 w-3 text-muted-foreground" />
                  </button>
                )}

                <button
                  type="button"
                  aria-label="แก้ไขชื่อเล่น"
                  onClick={() => {
                    playUiSnap();
                    setEditName(currentPlayer.nickname);
                    setEditOpen(true);
                  }}
                  className="sm:hidden inline-flex items-center justify-center h-8 w-8 rounded-md border-2 border-[#050608] bg-background text-muted-foreground hover:text-foreground cursor-pointer"
                >
                  <Pencil className="h-3.5 w-3.5" />
                </button>

                {currentPlayer.streak > 0 && (
                  <Badge variant="gold" className="tabular-nums">
                    <Flame className="h-3 w-3" />
                    x{currentPlayer.streak}
                  </Badge>
                )}

                <TicketBadge key={currentPlayer.id} count={currentPlayer.tickets ?? 0} overlay />
                <div className="relative">
                  <div
                    key={coinBumpKey}
                    className="animate-score-bump arcade-skew flex items-center gap-1.5 rounded-md border-2 border-[#050608] bg-primary px-3 py-1 text-sm font-black text-primary-foreground shadow-[3px_3px_0px_#050608] tabular-nums"
                  >
                    <Coins className="arcade-unskew h-3.5 w-3.5" />
                    <span className="arcade-unskew">{currentPlayer.coins}</span>
                  </div>

                  {coinDelta && (
                    <span
                      key={coinDelta.id}
                      className={cn(
                        "animate-coin-delta pointer-events-none absolute right-0 top-full mt-1 rounded border border-[#050608] px-1.5 py-0.5 text-[11px] font-black tabular-nums shadow-[2px_2px_0px_#050608] whitespace-nowrap",
                        coinDelta.diff > 0
                          ? "bg-success text-success-foreground"
                          : "bg-destructive text-destructive-foreground"
                      )}
                    >
                      {coinDelta.diff > 0 ? `+${coinDelta.diff}` : coinDelta.diff}
                    </span>
                  )}
                </div>
              </>
            )}

            <Button
              type="button"
              variant="ghost"
              size="icon"
              sound={false}
              onClick={handleToggleMute}
              aria-label={muted ? "เปิดเสียงเอฟเฟกต์" : "ปิดเสียงเอฟเฟกต์"}
              aria-pressed={muted}
              title={muted ? "Unmute SFX" : "Mute SFX"}
              className="h-8 w-8"
            >
              {muted ? (
                <VolumeX
                  className="h-4 w-4 text-muted-foreground"
                  aria-hidden="true"
                />
              ) : (
                <Volume2
                  className="h-4 w-4 text-primary"
                  aria-hidden="true"
                />
              )}
            </Button>

            <div className="hidden md:flex items-center gap-1 pl-1 border-l border-border">
              <Link
                href="/stage"
                onClick={() => playUiSnap()}
                title="Stage Projector View"
                className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <Monitor className="h-4 w-4" />
              </Link>
              <Link
                href="/admin"
                onClick={() => playUiSnap()}
                title="Staff Admin Console"
                className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
              >
                <Shield className="h-4 w-4" />
              </Link>
            </div>
          </div>
        </div>
      </header>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-sm">
          <h3 className="text-lg font-black tracking-tight mb-1">
            แก้ไขชื่อเล่น
          </h3>
          <p className="text-xs text-muted-foreground mb-4">
            Coin และ Hot Streak ของคุณจะยังคงอยู่ครบเหมือนเดิม
          </p>
          <form onSubmit={handleSaveNickname} className="flex flex-col gap-3">
            <Input
              value={editName}
              maxLength={24}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="ชื่อเล่นใหม่..."
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditOpen(false)}
              >
                ยกเลิก
              </Button>
              <Button
                type="submit"
                status={savingName ? "loading" : "idle"}
                loadingText="SYNCING..."
                disabled={savingName || !editName.trim()}
              >
                บันทึกชื่อ
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
});
