"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { TrackMeta } from "@/types/game";

export type HamsterPose = "idle" | "run" | "win" | "sad";

const preloadedSpriteTracks = new Set<string>();

export function getHamsterRunFrames(
  track: Pick<TrackMeta, "id" | "spriteBase">
): string[] {
  if (track.id === "webapp") {
    return [
      `${track.spriteBase}_run_1.png`,
      `${track.spriteBase}_run_2.png`,
      `${track.spriteBase}_run_3.png`,
      `${track.spriteBase}_run_4.png`,
    ];
  }
  return [`${track.spriteBase}_run_1.png`, `${track.spriteBase}_run_2.png`];
}

export const HamsterSprite = React.memo(function HamsterSprite({
  track,
  pose = "run",
  size = "md",
  running = false,
  className,
}: {
  track: TrackMeta;
  pose?: HamsterPose;
  size?: "sm" | "md" | "lg";
  running?: boolean;
  className?: string;
}) {
  const [frame, setFrame] = React.useState(0);
  const [imgFailed, setImgFailed] = React.useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = React.useState(false);

  const runFrames = React.useMemo(
    () => getHamsterRunFrames(track),
    [track.id, track.spriteBase]
  );

  React.useEffect(() => {
    if (
      typeof window === "undefined" ||
      typeof window.matchMedia !== "function"
    ) {
      return;
    }
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!mq) return;
    setPrefersReducedMotion(Boolean(mq.matches));

    const onChange = (event: MediaQueryListEvent) => {
      setPrefersReducedMotion(Boolean(event.matches));
    };

    if (typeof mq.addEventListener === "function") {
      mq.addEventListener("change", onChange);
      return () => mq.removeEventListener("change", onChange);
    }
    if (typeof mq.addListener === "function") {
      mq.addListener(onChange);
      return () => mq.removeListener(onChange);
    }
  }, []);

  React.useEffect(() => {
    if (typeof window === "undefined" || typeof Image === "undefined") return;
    const cacheKey = `${track.id}:${track.spriteBase}`;
    if (preloadedSpriteTracks.has(cacheKey)) return;
    preloadedSpriteTracks.add(cacheKey);

    for (const framePath of runFrames) {
      const img = new Image();
      img.decoding = "async";
      img.src = `${framePath}?v=4`;
    }
  }, [track.id, track.spriteBase, runFrames]);

  React.useEffect(() => {
    if (!running || pose !== "run" || prefersReducedMotion) return;
    const id = setInterval(() => {
      setFrame((f) => (f + 1) % runFrames.length);
    }, 160);
    return () => clearInterval(id);
  }, [running, pose, runFrames.length, prefersReducedMotion]);

  const baseSrc =
    pose === "run"
      ? running
        ? runFrames[frame % runFrames.length]
        : track.sprite
      : `${track.spriteBase}_${pose}.png`;
  const src = `${baseSrc}?v=4`;

  const dims =
    size === "lg"
      ? "h-14 w-14"
      : size === "sm"
        ? "h-9 w-9"
        : "h-11 w-11";

  if (imgFailed) {
    return (
      <div
        className={cn(
          "flex items-center justify-center rounded-md border-2 border-[#0b0d14] bg-card font-bold tracking-tight select-none shrink-0",
          dims,
          size === "lg" ? "text-sm" : "text-xs",
          running && !prefersReducedMotion && "animate-hamster-stride",
          className
        )}
        style={{ color: track.accent }}
        title={`${track.name} (${track.breed})`}
      >
        {track.code}
      </div>
    );
  }

  return (
    <img
      src={src}
      alt={`${track.name} — ${track.breed}`}
      decoding="async"
      onError={() => setImgFailed(true)}
      className={cn(
        "object-contain select-none shrink-0 drop-shadow-[0_2px_0_rgba(11,13,20,0.45)]",
        dims,
        running && !prefersReducedMotion && "animate-hamster-stride",
        className
      )}
    />
  );
});
