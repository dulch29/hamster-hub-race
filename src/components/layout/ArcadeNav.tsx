"use client";

import * as React from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Coins, Flame, Gamepad2, Monitor, Shield, Trophy } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import { Player, TRACK_MAP } from "@/types/game";

const PRIMARY_TABS = [
  { href: "/", label: "Arena", icon: Gamepad2 },
  { href: "/leaderboard", label: "Leaderboard", icon: Trophy },
];

export function ArcadeNav({
  currentPlayer,
}: {
  currentPlayer?: Player | null;
}) {
  const pathname = usePathname();
  const track = currentPlayer ? TRACK_MAP[currentPlayer.trackId] : null;

  const prevCoinsRef = React.useRef<number | null>(null);
  const [coinDelta, setCoinDelta] = React.useState<{
    id: number;
    diff: number;
  } | null>(null);
  const [coinBumpKey, setCoinBumpKey] = React.useState(0);

  React.useEffect(() => {
    if (!currentPlayer) {
      prevCoinsRef.current = null;
      return;
    }
    const prev = prevCoinsRef.current;
    if (prev !== null && prev !== currentPlayer.coins) {
      const diff = currentPlayer.coins - prev;
      const id = Date.now();
      setCoinDelta({ id, diff });
      setCoinBumpKey((k) => k + 1);
      const timer = setTimeout(() => {
        setCoinDelta((cur) => (cur?.id === id ? null : cur));
      }, 1150);
      prevCoinsRef.current = currentPlayer.coins;
      return () => clearTimeout(timer);
    }
    prevCoinsRef.current = currentPlayer.coins;
  }, [currentPlayer?.coins, currentPlayer]);

  return (
    <header className="sticky top-0 z-30 border-b-2 border-[#2b3040] bg-[#090a0d] shadow-[0_4px_0_#050608] zzz-stripes">
      <div className="mx-auto max-w-6xl px-4 h-14 flex items-center justify-between gap-3">
        {/* Brand + Primary Player Tabs */}
        <div className="flex items-center gap-3 min-w-0">
          <Link
            href="/"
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
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-black transition-[transform,background-color,border-color] duration-100 whitespace-nowrap border-2 active:translate-y-[1px]",
                    active
                      ? "bg-secondary text-primary border-[#050608] shadow-[2px_2px_0px_#050608]"
                      : "border-transparent text-muted-foreground hover:text-foreground hover:bg-accent"
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Right: RPG Player Wallet + Animated Coin Delta + Utility Links */}
        <div className="flex items-center gap-2 shrink-0">
          {currentPlayer && (
            <>
              {track && (
                <div className="hidden sm:flex items-center gap-1.5 rounded-md border-2 border-[#050608] bg-background px-2 py-0.5 text-xs font-black shadow-[2px_2px_0px_#050608]">
                  <img
                    src={track.logo}
                    alt={track.name}
                    className="h-5 w-5 rounded object-contain"
                  />
                  <span>{track.name}</span>
                </div>
              )}

              {currentPlayer.streak > 0 && (
                <Badge variant="gold" className="tabular-nums">
                  <Flame className="h-3 w-3" />
                  x{currentPlayer.streak}
                </Badge>
              )}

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

          <div className="hidden md:flex items-center gap-1 pl-1 border-l border-border">
            <Link
              href="/stage"
              title="Stage Projector View"
              className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Monitor className="h-4 w-4" />
            </Link>
            <Link
              href="/admin"
              title="Staff Admin Console"
              className="inline-flex items-center justify-center h-8 w-8 rounded-md text-muted-foreground hover:text-foreground hover:bg-accent transition-colors"
            >
              <Shield className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </div>
    </header>
  );
}
