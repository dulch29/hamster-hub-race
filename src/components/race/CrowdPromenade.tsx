"use client";

import * as React from "react";
import { ArrowUp, MousePointerClick, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { isSoundMuted, playWarpInSound } from "@/lib/sound";
import { cn } from "@/lib/utils";
import { CrowdState, Player, TRACK_MAP } from "@/types/game";

const CROWD_LIMIT_KEY = "hamsterhub_crowd_limit";
const CROWD_LIMIT_OPTIONS = [15, 30, 60, 999] as const;
const JUMP_SHOUTS = ["GO!", "HYPE!", "WOO!", "สู้ๆ!", "JACKPOT!", "สายเราโหด!"];

export function detectNewCrowdWarpIds(params: {
  crowdIds: string[];
  seenIds: ReadonlySet<string>;
  hydrated: boolean;
  deferPlayerId?: string | null;
}): { nextSeenIds: Set<string>; nextHydrated: boolean; warpIds: string[] } {
  const { crowdIds, seenIds, hydrated, deferPlayerId = null } = params;
  const nextSeenIds = new Set(seenIds);

  if (!hydrated) {
    if (crowdIds.length === 0) {
      return { nextSeenIds, nextHydrated: false, warpIds: [] };
    }
    for (const id of crowdIds) {
      nextSeenIds.add(id);
    }
    return { nextSeenIds, nextHydrated: true, warpIds: [] };
  }

  const warpIds: string[] = [];
  for (const id of crowdIds) {
    if (!nextSeenIds.has(id)) {
      nextSeenIds.add(id);
      if (id !== deferPlayerId) {
        warpIds.push(id);
      }
    }
  }

  return { nextSeenIds, nextHydrated: true, warpIds };
}

function isReducedMotion(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") {
    return false;
  }
  return Boolean(window.matchMedia("(prefers-reduced-motion: reduce)")?.matches);
}

interface ArenaSize {
  width: number;
  height: number;
}

const CrowdAvatarItem = React.memo(function CrowdAvatarItem({
  person,
  isMe,
  isStage,
  isWalking,
  shoutText,
  warpNonce,
  arenaSize,
}: {
  person: CrowdState;
  isMe: boolean;
  isStage: boolean;
  isWalking: boolean;
  shoutText: string | null;
  warpNonce: number;
  arenaSize: ArenaSize | null;
}) {
  const track = TRACK_MAP[person.trackId];
  const avatarSrc = `/sprites/avatars/${person.trackId}_${person.avatarIndex || 1}.png?v=3`;
  const isWarping = warpNonce > 0;

  const positionStyle: React.CSSProperties = arenaSize
    ? {
        left: 0,
        top: 0,
        transform: `translate3d(${(person.x / 100) * arenaSize.width}px, ${(person.y / 100) * arenaSize.height}px, 0) translate(-50%, -50%)`,
      }
    : {
        left: `${person.x}%`,
        top: `${person.y}%`,
      };

  return (
    <div
      className={cn(
        "absolute flex flex-col items-center pointer-events-none",
        arenaSize
          ? !isMe && "transition-transform duration-300 ease-out"
          : "-translate-x-1/2 -translate-y-1/2",
        isMe ? "z-30" : "z-20"
      )}
      style={positionStyle}
    >
      {/* Layer 4: WARP IN! Callout Badge */}
      {isWarping && (
        <div
          key={`callout-${warpNonce}`}
          className="pointer-events-none absolute -top-6 left-1/2 -translate-x-1/2 z-50"
        >
          <span
            className="animate-warp-callout inline-block rounded border-2 border-[#050608] bg-[#090a0d] px-1.5 py-0.5 text-[9px] font-black italic tracking-wider uppercase whitespace-nowrap shadow-[2px_2px_0px_#050608]"
            style={{ borderColor: track.accent, color: track.accent }}
          >
            WARP IN!
          </span>
        </div>
      )}

      {/* Comic Jump Shout Bubble (Top Overlay) */}
      {isMe && shoutText && (
        <div className="animate-pop-float relative z-50 mb-1 flex flex-col items-center">
          <span className="rounded-md bg-primary text-primary-foreground border-2 border-[#0a0b0f] px-2 py-0.5 text-[11px] font-black italic shadow-[2px_2px_0px_#0a0b0f] whitespace-nowrap">
            {shoutText}
          </span>
          <span
            aria-hidden="true"
            className="h-1.5 w-1.5 rotate-45 bg-primary border-r-2 border-b-2 border-[#0a0b0f] -mt-1"
          />
        </div>
      )}

      {/* Floating Nameplate */}
      <span
        className={cn(
          "px-1.5 py-0.5 rounded border border-[#050608] text-[10px] font-black leading-none mb-0.5 whitespace-nowrap shadow-[2px_2px_0px_#050608]",
          isMe ? "bg-[#ff463a] text-white" : "bg-[#090a0d]/90 text-white"
        )}
      >
        {isMe ? `YOU (${person.nickname})` : person.nickname}
      </span>

      {/* Transparent Blob Avatar Sprite + Warp Beam / Shockwave / Squash Landing */}
      <div className="relative flex items-center justify-center">
        {/* Layer 1: Vertical Warp Beam */}
        {isWarping && (
          <span
            key={`beam-${warpNonce}`}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-1 left-1/2 -translate-x-1/2 z-10 flex justify-center"
          >
            <span
              className="animate-warp-beam block h-24 w-7 rounded-t-full"
              style={{
                background: `linear-gradient(to top, ${track.accent}cc, ${track.accent}33 60%, transparent)`,
              }}
            />
          </span>
        )}

        {/* Layer 2: Ground Shockwave Ring */}
        {isWarping && (
          <span
            key={`ring-${warpNonce}`}
            aria-hidden="true"
            className="pointer-events-none absolute bottom-0 left-1/2 -translate-x-1/2 z-10"
          >
            <span
              className="animate-warp-shockwave block h-4 w-10 rounded-full border-2"
              style={{ borderColor: track.accent }}
            />
          </span>
        )}

        {/* Layer 3: Bangboo Squash & Stretch Landing */}
        <div
          className={cn(
            "relative z-20",
            isWarping
              ? "animate-warp-land"
              : person.jumping
                ? "animate-crowd-jump"
                : isMe && isWalking
                  ? "animate-hamster-stride"
                  : "animate-avatar-breathe"
          )}
        >
          <img
            src={avatarSrc}
            alt={person.nickname}
            decoding="async"
            className={cn(
              "object-contain",
              isStage ? "h-12 w-12" : "h-10 w-10",
              person.facing === "left" && "-scale-x-100"
            )}
            style={{
              filter: isMe
                ? `drop-shadow(0 0 4px ${track.accent})`
                : "drop-shadow(0 2px 0 rgba(5,6,8,0.65))",
            }}
          />
        </div>
      </div>

      {/* Ground Contact Shadow */}
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-6 rounded-full bg-black/40 -mt-1 transition-transform duration-150",
          person.jumping && "scale-75 opacity-50"
        )}
      />
    </div>
  );
});

export const CrowdPromenade = React.memo(function CrowdPromenade({
  crowdMap,
  currentPlayer,
  onMoveSelf,
  isStage = false,
  warpSelfTrigger = 0,
  soundEnabled = true,
}: {
  crowdMap: Record<string, CrowdState>;
  currentPlayer: Player | null;
  onMoveSelf?: (state: CrowdState) => void;
  isStage?: boolean;
  warpSelfTrigger?: number;
  soundEnabled?: boolean;
}) {
  const [visibleLimit, setVisibleLimit] = React.useState<number>(30);
  const [isWalking, setIsWalking] = React.useState(false);
  const [shoutText, setShoutText] = React.useState<string | null>(null);
  const [arenaSize, setArenaSize] = React.useState<ArenaSize | null>(null);
  const [warpingMap, setWarpingMap] = React.useState<Record<string, number>>({});
  const [activeTarget, setActiveTarget] = React.useState<{
    x: number;
    y: number;
  } | null>(null);
  const [waypoint, setWaypoint] = React.useState<{
    id: number;
    x: number;
    y: number;
  } | null>(null);
  const [localPos, setLocalPos] = React.useState<{
    x: number;
    y: number;
    facing: "left" | "right";
    jumping: boolean;
  }>({
    x: 28,
    y: 58,
    facing: "right",
    jumping: false,
  });

  const posRef = React.useRef(localPos);
  const targetRef = React.useRef<{ x: number; y: number } | null>(null);
  const lastBroadcastRef = React.useRef<number>(0);
  const jumpTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const waypointTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const hydrationTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const warpTimersRef = React.useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );
  const seenIdsRef = React.useRef<Set<string>>(new Set());
  const hydratedRef = React.useRef(false);
  const warpNonceRef = React.useRef(0);
  const lastWarpSoundAtRef = React.useRef(0);
  const currentPlayerIdRef = React.useRef<string | null>(currentPlayer?.id ?? null);
  currentPlayerIdRef.current = currentPlayer?.id ?? null;

  const arenaRef = React.useRef<HTMLDivElement | null>(null);
  const cursorRef = React.useRef<HTMLDivElement | null>(null);
  const cursorInnerRef = React.useRef<HTMLDivElement | null>(null);
  const rafIdRef = React.useRef<number | null>(null);
  const lastFrameTimeRef = React.useRef<number>(0);
  const isWalkingRef = React.useRef<boolean>(false);

  React.useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const saved = Number(window.localStorage.getItem(CROWD_LIMIT_KEY));
        if (saved && CROWD_LIMIT_OPTIONS.includes(saved as 15 | 30 | 60 | 999)) {
          setVisibleLimit(saved);
        }
      } catch {
        // Ignore restricted storage access
      }
    }
  }, []);

  React.useEffect(() => {
    const el = arenaRef.current;
    if (!el) return;

    const measure = () => {
      const rect = el.getBoundingClientRect();
      const width = rect.width || el.clientWidth;
      const height = rect.height || el.clientHeight;
      if (width > 0 && height > 0) {
        setArenaSize((prev) =>
          prev &&
          Math.abs(prev.width - width) < 0.5 &&
          Math.abs(prev.height - height) < 0.5
            ? prev
            : { width, height }
        );
      }
    };

    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  React.useEffect(() => {
    if (currentPlayer && crowdMap[currentPlayer.id]) {
      const existing = crowdMap[currentPlayer.id];
      posRef.current = {
        x: existing.x,
        y: existing.y,
        facing: existing.facing,
        jumping: false,
      };
      setLocalPos(posRef.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentPlayer?.id]);

  const emitPosition = React.useCallback(
    (force = false) => {
      if (!currentPlayer || !onMoveSelf) return;
      const now = Date.now();
      if (!force && now - lastBroadcastRef.current < 280) return;
      lastBroadcastRef.current = now;

      onMoveSelf({
        playerId: currentPlayer.id,
        nickname: currentPlayer.nickname,
        trackId: currentPlayer.trackId,
        avatarIndex: currentPlayer.avatarIndex ?? 1,
        x: Number(posRef.current.x.toFixed(1)),
        y: Number(posRef.current.y.toFixed(1)),
        jumping: posRef.current.jumping,
        facing: posRef.current.facing,
        updatedAt: now,
      });
    },
    [currentPlayer, onMoveSelf]
  );

  const stopWalkLoop = React.useCallback(() => {
    if (rafIdRef.current !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafIdRef.current);
      rafIdRef.current = null;
    }
    if (isWalkingRef.current) {
      isWalkingRef.current = false;
      setIsWalking(false);
    }
  }, []);

  const stepWalk = React.useCallback(
    (now: number) => {
      if (!targetRef.current) {
        stopWalkLoop();
        return;
      }

      const dt = Math.min(0.05, Math.max(0, (now - lastFrameTimeRef.current) / 1000));
      lastFrameTimeRef.current = now;

      const tx = targetRef.current.x - posRef.current.x;
      const ty = targetRef.current.y - posRef.current.y;
      const dist = Math.hypot(tx, ty);

      if (dist < 1.0) {
        targetRef.current = null;
        setActiveTarget(null);
        emitPosition(true);
        stopWalkLoop();
        return;
      }

      const dx = tx / dist;
      const dy = ty / dist;
      const speedX = 32;
      const speedY = 42;
      const nextX = Math.max(4, Math.min(96, posRef.current.x + dx * speedX * dt));
      const nextY = Math.max(22, Math.min(82, posRef.current.y + dy * speedY * dt));
      const facing =
        dx < -0.05 ? "left" : dx > 0.05 ? "right" : posRef.current.facing;

      posRef.current = {
        ...posRef.current,
        x: nextX,
        y: nextY,
        facing,
      };
      setLocalPos(posRef.current);
      emitPosition(false);

      rafIdRef.current = requestAnimationFrame(stepWalk);
    },
    [emitPosition, stopWalkLoop]
  );

  const startWalkLoop = React.useCallback(() => {
    if (typeof requestAnimationFrame !== "function") return;
    if (rafIdRef.current !== null) return;
    lastFrameTimeRef.current = performance.now();
    if (!isWalkingRef.current) {
      isWalkingRef.current = true;
      setIsWalking(true);
    }
    rafIdRef.current = requestAnimationFrame(stepWalk);
  }, [stepWalk]);

  React.useEffect(() => {
    if (!currentPlayer || isStage) {
      targetRef.current = null;
      setActiveTarget(null);
      stopWalkLoop();
    }
  }, [currentPlayer, isStage, stopWalkLoop]);

  const triggerWarpIn = React.useCallback(
    (ids: string[], forceSound = false) => {
      if (ids.length === 0) return;

      const canPlaySound =
        soundEnabled &&
        !isSoundMuted() &&
        (forceSound || isStage || Boolean(currentPlayerIdRef.current));
      if (canPlaySound) {
        const now = Date.now();
        if (forceSound || now - lastWarpSoundAtRef.current >= 350) {
          lastWarpSoundAtRef.current = now;
          playWarpInSound();
        }
      }

      if (isReducedMotion()) return;

      const nonce = ++warpNonceRef.current;
      setWarpingMap((prev) => {
        const next = { ...prev };
        for (const id of ids) {
          next[id] = nonce;
        }
        return next;
      });

      for (const id of ids) {
        const existingTimer = warpTimersRef.current.get(id);
        if (existingTimer) clearTimeout(existingTimer);
        const timer = setTimeout(() => {
          warpTimersRef.current.delete(id);
          setWarpingMap((prev) => {
            if (prev[id] !== nonce) return prev;
            const next = { ...prev };
            delete next[id];
            return next;
          });
        }, 1100);
        warpTimersRef.current.set(id, timer);
      }
    },
    [soundEnabled, isStage]
  );

  React.useEffect(() => {
    if (!hydratedRef.current) {
      hydrationTimerRef.current = setTimeout(() => {
        hydrationTimerRef.current = null;
        hydratedRef.current = true;
      }, 1200);
    }

    const warpTimers = warpTimersRef.current;
    return () => {
      stopWalkLoop();
      if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
      if (waypointTimerRef.current) clearTimeout(waypointTimerRef.current);
      if (hydrationTimerRef.current) clearTimeout(hydrationTimerRef.current);
      for (const timer of warpTimers.values()) {
        clearTimeout(timer);
      }
      warpTimers.clear();
    };
  }, [stopWalkLoop]);

  const allEntries = React.useMemo(() => Object.values(crowdMap), [crowdMap]);

  React.useEffect(() => {
    const result = detectNewCrowdWarpIds({
      crowdIds: allEntries.map((e) => e.playerId),
      seenIds: seenIdsRef.current,
      hydrated: hydratedRef.current,
      deferPlayerId:
        warpSelfTrigger !== undefined ? (currentPlayer?.id ?? null) : null,
    });
    seenIdsRef.current = result.nextSeenIds;
    if (!hydratedRef.current && result.nextHydrated) {
      hydratedRef.current = true;
      if (hydrationTimerRef.current) {
        clearTimeout(hydrationTimerRef.current);
        hydrationTimerRef.current = null;
      }
    }
    if (result.warpIds.length > 0) {
      triggerWarpIn(result.warpIds, false);
    }
  }, [allEntries, currentPlayer?.id, warpSelfTrigger, triggerWarpIn]);

  React.useEffect(() => {
    if (!warpSelfTrigger || warpSelfTrigger <= 0) return;
    const selfId = currentPlayerIdRef.current;
    if (!selfId) return;
    seenIdsRef.current.add(selfId);
    triggerWarpIn([selfId], true);
  }, [warpSelfTrigger, triggerWarpIn]);

  const triggerJump = React.useCallback(() => {
    if (!currentPlayer) return;
    if (posRef.current.jumping) return;

    posRef.current = { ...posRef.current, jumping: true };
    setLocalPos(posRef.current);
    setShoutText(JUMP_SHOUTS[Math.floor(Math.random() * JUMP_SHOUTS.length)]);
    emitPosition(true);

    if (jumpTimerRef.current) clearTimeout(jumpTimerRef.current);
    jumpTimerRef.current = setTimeout(() => {
      jumpTimerRef.current = null;
      posRef.current = { ...posRef.current, jumping: false };
      setLocalPos(posRef.current);
      setShoutText(null);
      emitPosition(true);
    }, 450);
  }, [currentPlayer, emitPosition]);

  // Spacebar shortcut for Jump (purely optional convenience; movement is 100% Point-to-Move)
  React.useEffect(() => {
    if (!currentPlayer || isStage) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName?.toLowerCase();
      if (tag === "input" || tag === "textarea" || tag === "select") return;
      if (e.code === "Space") {
        e.preventDefault();
        triggerJump();
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [currentPlayer, isStage, triggerJump]);

  const handlePromenadeTap = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!currentPlayer || isStage || !arenaRef.current) return;
    const rect = arenaRef.current.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const pctX = Math.max(4, Math.min(96, ((e.clientX - rect.left) / rect.width) * 100));
    const pctY = Math.max(22, Math.min(82, ((e.clientY - rect.top) / rect.height) * 100));
    targetRef.current = { x: pctX, y: pctY };
    setActiveTarget({ x: pctX, y: pctY });
    startWalkLoop();

    const pingId = Date.now();
    setWaypoint({ id: pingId, x: pctX, y: pctY });
    if (waypointTimerRef.current) clearTimeout(waypointTimerRef.current);
    waypointTimerRef.current = setTimeout(() => {
      waypointTimerRef.current = null;
      setWaypoint((cur) => (cur?.id === pingId ? null : cur));
    }, 650);
  };

  const hideCursorReticle = () => {
    if (cursorRef.current) {
      cursorRef.current.style.opacity = "0";
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (
      !currentPlayer ||
      isStage ||
      e.pointerType !== "mouse" ||
      !arenaRef.current ||
      !cursorRef.current
    ) {
      return;
    }
    const rect = arenaRef.current.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    cursorRef.current.style.opacity = "1";
    cursorRef.current.style.transform = `translate3d(${x}px, ${y}px, 0) translate(-50%, -50%)`;
    if (cursorInnerRef.current) {
      cursorInnerRef.current.style.transform =
        e.buttons === 1 ? "scale(0.75)" : "scale(1)";
    }
  };

  const otherCrowd = React.useMemo(() => {
    return allEntries
      .filter((c) => c.playerId !== currentPlayer?.id)
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(
        0,
        visibleLimit >= 999
          ? undefined
          : Math.max(0, visibleLimit - (currentPlayer ? 1 : 0))
      );
  }, [allEntries, currentPlayer?.id, visibleLimit]);

  const selfEntry = React.useMemo<CrowdState | null>(() => {
    if (!currentPlayer) return null;
    return {
      playerId: currentPlayer.id,
      nickname: currentPlayer.nickname,
      trackId: currentPlayer.trackId,
      avatarIndex: currentPlayer.avatarIndex ?? 1,
      x: localPos.x,
      y: localPos.y,
      jumping: localPos.jumping,
      facing: localPos.facing,
      updatedAt: 0,
    };
  }, [currentPlayer, localPos]);

  return (
    <div className="relative z-20 border-x-2 border-[#2e3140] overflow-visible">
      {/* Dark Urban Concrete Spectator Plaza */}
      <div
        ref={arenaRef}
        onClick={handlePromenadeTap}
        onPointerMove={handlePointerMove}
        onPointerDown={(e) => {
          if (e.pointerType === "mouse" && cursorInnerRef.current) {
            cursorInnerRef.current.style.transform = "scale(0.75)";
          }
        }}
        onPointerUp={() => {
          if (cursorInnerRef.current) {
            cursorInnerRef.current.style.transform = "scale(1)";
          }
        }}
        onPointerLeave={hideCursorReticle}
        className={cn(
          "relative urban-plaza select-none overflow-visible",
          isStage ? "h-44 sm:h-52" : "h-40 sm:h-44 sm:cursor-none"
        )}
      >
        {/* Top Stadium Ambient Shadow */}
        <div className="absolute inset-x-0 top-0 h-5 bg-black/35 pointer-events-none" />

        {/* Glowing Mini Betting Kiosks along the fence */}
        <div className="absolute top-1.5 inset-x-0 flex justify-around pointer-events-none">
          {[1, 2, 3, 4].map((k) => (
            <div
              key={k}
              className="h-6 w-8 rounded-sm border-2 border-[#0a0b0f] bg-[#2e3140] flex items-center justify-center shadow-[2px_2px_0px_#0a0b0f]"
            >
              <div className="h-3 w-5 bg-[#0a0b0f] rounded-[1px] flex items-center justify-center">
                <span className="h-1 w-3 bg-primary/90 rounded-full" />
              </div>
            </div>
          ))}
        </div>

        {/* Active Target Beacon while walking */}
        {activeTarget && (
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 z-10 flex items-center justify-center"
            style={{ left: `${activeTarget.x}%`, top: `${activeTarget.y}%` }}
          >
            <span className="h-3.5 w-3.5 rounded-full border-2 border-[#050608] bg-primary/80 shadow-[0_0_8px_#e5ff00]" />
          </div>
        )}

        {/* Volt Waypoint Ping Ring on Click/Tap */}
        {waypoint && (
          <div
            key={waypoint.id}
            className="animate-waypoint-ping pointer-events-none absolute h-8 w-8 rounded-full border-[3px] border-primary z-10"
            style={{ left: `${waypoint.x}%`, top: `${waypoint.y}%` }}
          />
        )}

        {/* ZZZ Tactical Reticle Cursor (Desktop Point-to-Move, DOM-ref updated) */}
        {!isStage && currentPlayer && (
          <div
            ref={cursorRef}
            aria-hidden="true"
            className="hidden sm:flex pointer-events-none absolute left-0 top-0 z-50 items-center justify-center"
            style={{
              opacity: 0,
              transform: "translate3d(-9999px, -9999px, 0) translate(-50%, -50%)",
            }}
          >
            <div
              ref={cursorInnerRef}
              className="relative flex items-center justify-center transition-transform duration-75"
            >
              <div className="relative h-7 w-7">
                <span className="absolute top-0 left-0 h-2 w-2 border-t-[2.5px] border-l-[2.5px] border-primary drop-shadow-[0_1px_0_#050608]" />
                <span className="absolute top-0 right-0 h-2 w-2 border-t-[2.5px] border-r-[2.5px] border-primary drop-shadow-[0_1px_0_#050608]" />
                <span className="absolute bottom-0 left-0 h-2 w-2 border-b-[2.5px] border-l-[2.5px] border-primary drop-shadow-[0_1px_0_#050608]" />
                <span className="absolute bottom-0 right-0 h-2 w-2 border-b-[2.5px] border-r-[2.5px] border-primary drop-shadow-[0_1px_0_#050608]" />
                <span className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 h-1.5 w-1.5 rounded-full bg-primary border border-[#050608]" />
              </div>
              <span className="absolute top-full mt-0.5 rounded bg-[#090a0d] border border-primary/70 px-1 py-0 text-[8px] font-black italic tracking-wider text-primary leading-tight">
                MOVE
              </span>
            </div>
          </div>
        )}

        {/* Remote Crowd Avatars */}
        {otherCrowd.map((person) => (
          <CrowdAvatarItem
            key={person.playerId}
            person={person}
            isMe={false}
            isStage={isStage}
            isWalking={false}
            shoutText={null}
            warpNonce={warpingMap[person.playerId] ?? 0}
            arenaSize={arenaSize}
          />
        ))}

        {/* Local Player Avatar */}
        {selfEntry && (
          <CrowdAvatarItem
            key={selfEntry.playerId}
            person={selfEntry}
            isMe={true}
            isStage={isStage}
            isWalking={isWalking}
            shoutText={shoutText}
            warpNonce={warpingMap[selfEntry.playerId] ?? 0}
            arenaSize={arenaSize}
          />
        )}

        {/* Point-to-Move Jump Button */}
        {!isStage && currentPlayer && (
          <Button
            type="button"
            size="sm"
            onPointerEnter={hideCursorReticle}
            onClick={(e) => {
              e.stopPropagation();
              triggerJump();
            }}
            className="absolute bottom-2.5 right-2.5 z-40 cursor-pointer"
          >
            <ArrowUp className="h-3.5 w-3.5" />
            JUMP
          </Button>
        )}
      </div>

      {/* Crowd Control & Visibility Bar */}
      <div className="bg-[#090a0d] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 text-muted-foreground">
          <Users className="h-3.5 w-3.5 text-primary" />
          <span>
            ผู้ชมในลาน: <strong className="text-foreground tabular-nums">{allEntries.length}</strong>
          </span>
          {!isStage && (
            <span className="hidden sm:inline-flex items-center gap-1 text-primary/90 font-semibold">
              <MousePointerClick className="h-3.5 w-3.5" />
              คลิกหรือแตะบนลานอิฐเพื่อเดิน
            </span>
          )}
        </div>

        <div className="flex items-center gap-1.5">
          <span className="text-muted-foreground">แสดงคนดู:</span>
          {CROWD_LIMIT_OPTIONS.map((opt) => (
            <button
              key={opt}
              type="button"
              onClick={() => {
                setVisibleLimit(opt);
                if (typeof window !== "undefined") {
                  try {
                    window.localStorage.setItem(CROWD_LIMIT_KEY, String(opt));
                  } catch {
                    // Ignore restricted storage access
                  }
                }
              }}
              className={cn(
                "px-2 py-0.5 rounded border text-[11px] font-black cursor-pointer transition-colors duration-100 tabular-nums",
                visibleLimit === opt
                  ? "bg-primary text-primary-foreground border-[#050608]"
                  : "bg-card text-muted-foreground border-[#2b3040] hover:text-foreground"
              )}
            >
              {opt === 999 ? "ทั้งหมด" : opt}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
});
