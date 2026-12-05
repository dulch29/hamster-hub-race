"use client";

import * as React from "react";
import { Crown, Flag, Flame, Sparkles, Zap } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import {
  CheerEvent,
  Round,
  RoundStatus,
  Team,
  TRACKS,
  TrackId,
  TrackRacePosition,
} from "@/types/game";
import { HamsterSprite } from "./HamsterSprite";

const CHEER_META: Record<
  CheerEvent["kind"],
  { label: string; color: string; Icon: typeof Sparkles }
> = {
  seed: { label: "SEED", color: "#f2b705", Icon: Sparkles },
  fire: { label: "BLAZE", color: "#e84a3c", Icon: Flame },
  clap: { label: "HYPE", color: "#38bdf8", Icon: Zap },
};

export const HamsterRaceTrack = React.memo(function HamsterRaceTrack({
  positions,
  cheers,
  variant = "compact",
  activeTrackId,
  activeTeamsByTrack,
  activeRounds = [],
  roundStatus,
  winningTeamName,
  overdrive = false,
  disabledTrackIds = [],
}: {
  positions: Record<TrackId, TrackRacePosition>;
  cheers: CheerEvent[];
  variant?: "compact" | "stage";
  activeTrackId?: TrackId | null;
  activeTeamsByTrack?: Partial<Record<TrackId, Team>>;
  activeRounds?: Round[];
  roundStatus?: RoundStatus | null;
  winningTeamName?: string | null;
  overdrive?: boolean;
  disabledTrackIds?: TrackId[];
}) {
  const isStage = variant === "stage";
  const laneMeasureRef = React.useRef<HTMLDivElement | null>(null);
  const [laneWidth, setLaneWidth] = React.useState<number | null>(null);

  React.useEffect(() => {
    const el = laneMeasureRef.current;
    if (!el) return;

    const measure = () => {
      const nextWidth = el.getBoundingClientRect().width || el.clientWidth;
      if (nextWidth > 0) {
        setLaneWidth((prev) =>
          prev !== null && Math.abs(prev - nextWidth) < 0.5 ? prev : nextWidth
        );
      }
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const leaderTrackId = React.useMemo(() => {
    let bestId: TrackId | null = null;
    let bestSeg = 0;
    for (const track of TRACKS) {
      if (disabledTrackIds.includes(track.id)) continue;
      const seg = positions[track.id]?.segment ?? 0;
      if (seg > bestSeg) {
        bestSeg = seg;
        bestId = track.id;
      }
    }
    return bestId;
  }, [positions, disabledTrackIds]);

  const roundByTeamId = React.useMemo(() => {
    const map = new Map<string, Round>();
    for (const r of activeRounds) {
      map.set(r.teamId, r);
    }
    return map;
  }, [activeRounds]);

  const cheersByTrack = React.useMemo(() => {
    const grouped: Record<TrackId, CheerEvent[]> = {
      unity_3d: [],
      unity_2d: [],
      webapp: [],
      roblox: [],
      portfolio: [],
    };
    for (const cheer of cheers) {
      grouped[cheer.trackId].push(cheer);
    }
    for (const track of TRACKS) {
      if (grouped[track.id].length > 6) {
        grouped[track.id] = grouped[track.id].slice(-6);
      }
    }
    return grouped;
  }, [cheers]);

  return (
    <div
      className={cn(
        "relative z-10 rounded-t-xl border-2 border-b-0 bg-card overflow-hidden transition-colors duration-200",
        overdrive ? "animate-overdrive-pulse border-primary" : "border-[#2e3140]"
      )}
    >
      {/* Top Stadium Broadcast Header */}
      <div className="flex items-center justify-between gap-3 px-4 py-2 bg-[#0a0b0f] text-foreground zzz-stripes">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="zzz-chamfer bg-primary text-primary-foreground px-3.5 py-0.5">
            <span className="text-xs font-black italic tracking-tight uppercase">
              Hamster Street Derby
            </span>
          </div>
          {overdrive && (
            <Badge variant="gold" className="animate-combo-slam text-[10px]">
              OVERDRIVE
            </Badge>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0 text-xs font-black italic text-primary">
          <Flag className="h-3.5 w-3.5" />
          <span>FINISH LINE</span>
        </div>
      </div>

      {/* Top Street-Curb Barrier */}
      <div className="h-2.5 street-curb border-y-2 border-[#0a0b0f]" />

      {/* Dark Carbon Asphalt Marathon Course (No 1-10 Grid Clutter) */}
      <div className="relative marathon-asphalt">
        <div className="flex flex-col divide-y-2 divide-[#2e3140]/80">
          {TRACKS.filter((track) => !disabledTrackIds.includes(track.id)).map((track, laneIdx) => {
            const pos = positions[track.id] ?? {
              trackId: track.id,
              segment: 0,
              betCount: 0,
              accuracyRate: 0,
              avgJudgeScore: 0,
            };
            const pct = Math.max(6, Math.min(92, (pos.segment / 10) * 86 + 6));
            const progressPct = Math.max(0, Math.min(100, (pos.segment / 10) * 100));
            const isLeader = leaderTrackId === track.id;
            const laneTeam = activeTeamsByTrack?.[track.id] ?? null;
            const laneRound = laneTeam
              ? roundByTeamId.get(laneTeam.id) ?? null
              : null;
            const laneStatus = laneRound?.status ?? roundStatus ?? null;
            const isPresenting =
              Boolean(laneTeam) || activeTrackId === track.id;
            const trackCheers = cheersByTrack[track.id];
            const isRoundSettled = laneStatus === "settled" && isPresenting;
            const isMoving =
              pos.segment > 0 || trackCheers.length > 0 || laneStatus === "open";
            const pose = isRoundSettled ? "win" : "run";

            return (
              <div
                key={track.id}
                className={cn(
                  "relative flex items-stretch transition-colors duration-150",
                  isStage ? "h-20" : "h-16 sm:h-[70px]",
                  isPresenting ? "bg-[#252836]/80" : "bg-transparent"
                )}
              >
                {/* 1. LEFT: Dedicated Non-Overlapping Starting Gate Stall */}
                <div
                  className={cn(
                    "shrink-0 flex items-center gap-2.5 px-2.5 sm:px-3 bg-[#14161e] border-r-[3px] border-dashed border-[#f4f2ec]/80 z-20",
                    isStage ? "w-48 sm:w-56" : "w-[100px] sm:w-44"
                  )}
                  style={{
                    borderLeftWidth: "4px",
                    borderLeftColor: track.accent,
                  }}
                >
                  <span className="rpg-hex h-5 w-5 bg-[#0a0b0f] text-primary text-[10px] font-black flex items-center justify-center shrink-0 tabular-nums">
                    {laneIdx + 1}
                  </span>

                  <img
                    src={track.logo}
                    alt={track.name}
                    className="h-9 w-9 rounded-lg object-contain shrink-0"
                  />

                  <div className="hidden sm:flex flex-col min-w-0 leading-tight">
                    <span className="text-xs font-black text-foreground whitespace-nowrap truncate">
                      {laneTeam ? laneTeam.name : track.name}
                    </span>
                    <span className="text-[11px] font-bold text-primary tabular-nums whitespace-nowrap">
                      {laneTeam ? `${track.name} · ` : ""}
                      {pos.betCount} โพย
                    </span>
                  </div>
                </div>

                {/* 2. RIGHT: Continuous Marathon Asphalt Lane */}
                <div
                  ref={laneIdx === 0 ? laneMeasureRef : undefined}
                  className="relative flex-1 overflow-hidden"
                >
                  {/* Scrolling Marathon Road Dash Lines */}
                  <div
                    aria-hidden="true"
                    className={cn(
                      "pointer-events-none absolute top-1/2 -translate-y-1/2 -left-12 -right-12 h-0.5 opacity-35",
                      isMoving && "animate-road-scroll"
                    )}
                    style={{
                      backgroundImage:
                        "repeating-linear-gradient(to right, #9b9fb0 0px, #9b9fb0 22px, transparent 22px, transparent 48px)",
                    }}
                  />

                  {/* Checkered Finish Line on Right Edge */}
                  <div className="absolute inset-y-0 right-3 sm:right-5 w-3.5 arcade-finish-line border-x-2 border-[#0a0b0f] pointer-events-none z-10" />

                  {/* Smooth Energy Boost Rail (GPU scaleX) */}
                  <div
                    className={cn(
                      "absolute bottom-1.5 left-2 right-7 sm:right-9 h-1.5 rounded-full bg-[#0a0b0f] border overflow-hidden z-10 pointer-events-none transition-colors duration-150",
                      trackCheers.length > 0 ? "border-primary" : "border-[#2e3140]"
                    )}
                  >
                    <div
                      className="h-full w-full origin-left transition-transform duration-500 ease-out will-change-transform"
                      style={{
                        transform: `scaleX(${progressPct / 100})`,
                        backgroundColor: track.accent,
                      }}
                    />
                  </div>

                  {/* Running Hamster + Speed Streaks */}
                  <div
                    className={cn(
                      "absolute top-[45%] z-20 flex items-center gap-1",
                      laneWidth !== null
                        ? "transition-transform duration-500 ease-out will-change-transform"
                        : "-translate-y-1/2 -translate-x-1/2"
                    )}
                    style={
                      laneWidth !== null
                        ? {
                            left: 0,
                            transform: `translate3d(${(pct / 100) * laneWidth}px, -50%, 0) translateX(-50%)`,
                          }
                        : { left: `${pct}%` }
                    }
                  >
                    {isMoving && !isRoundSettled && (
                      <div
                        aria-hidden="true"
                        className="flex flex-col gap-1 -mr-1 opacity-75"
                      >
                        <span className="h-0.5 w-4 rounded-full bg-foreground/80" />
                        <span className="h-0.5 w-2.5 rounded-full bg-primary ml-1.5" />
                        <span className="h-0.5 w-3.5 rounded-full bg-foreground/80" />
                      </div>
                    )}
                    <HamsterSprite
                      track={track}
                      pose={pose}
                      size={isStage ? "lg" : "md"}
                      running={isMoving}
                    />
                    {isLeader && (
                      <Badge variant="gold" className="hidden sm:inline-flex px-1.5 py-0 text-[10px]">
                        <Crown className="h-3 w-3" />
                        นำ
                      </Badge>
                    )}
                  </div>

                  {/* Presenting Live Pill */}
                  {isPresenting && (
                    <Badge
                      variant="success"
                      className="absolute right-8 sm:right-11 top-1.5 z-10 text-[9px] px-1.5 py-0"
                    >
                      LIVE
                    </Badge>
                  )}

                  {/* Winner Callout Banner */}
                  {isRoundSettled && (
                    <div className="absolute right-8 sm:right-12 top-1/2 -translate-y-1/2 z-30 arcade-skew bg-[#0a0b0f] border-2 border-primary px-3 py-1 shadow-[3px_3px_0px_#0a0b0f] animate-jackpot-pop">
                      <span className="arcade-unskew inline-block text-xs sm:text-sm font-black text-primary tracking-tight">
                        {laneRound?.actualScore
                          ? `${laneRound.actualScore} PTS`
                          : "SETTLED"}{" "}
                        · {laneTeam?.name ?? winningTeamName ?? track.name}
                      </span>
                    </div>
                  )}

                  {/* Floating Kinetic Cheer Callout Chips */}
                  <div className="absolute inset-0 pointer-events-none overflow-hidden z-30">
                    {trackCheers.map((cheer, idx) => {
                      const meta = CHEER_META[cheer.kind];
                      const Icon = meta.Icon;
                      return (
                        <div
                          key={cheer.id}
                          className="animate-cheer-float absolute bottom-2 flex items-center gap-1 rounded border-2 border-[#0a0b0f] bg-[#111217]/95 px-1.5 py-0.5 text-[10px] font-black italic text-foreground whitespace-nowrap shadow-[2px_2px_0px_#0a0b0f]"
                          style={{
                            left: `${Math.min(82, Math.max(12, pct + (idx % 3) * 4 - 4))}%`,
                          }}
                        >
                          <Icon
                            className="h-3 w-3 shrink-0"
                            style={{ color: meta.color }}
                          />
                          <span style={{ color: meta.color }}>{meta.label}</span>
                          <span className="text-foreground/90 not-italic font-bold">
                            {cheer.nickname}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Bottom Street-Curb Divider */}
      <div className="h-2.5 street-curb border-y-2 border-[#0a0b0f]" />
    </div>
  );
});
