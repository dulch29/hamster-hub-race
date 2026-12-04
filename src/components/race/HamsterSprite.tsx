"use client";

import * as React from "react";
import { cn } from "@/lib/utils";
import { TrackMeta } from "@/types/game";

export type HamsterPose = "idle" | "run" | "win" | "sad";

export function HamsterSprite({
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

  const runFrames = React.useMemo(() => {
    if (track.id === "webapp") {
      return [
        `${track.spriteBase}_run_1.png`,
        `${track.spriteBase}_run_2.png`,
        `${track.spriteBase}_run_3.png`,
        `${track.spriteBase}_run_4.png`,
      ];
    }
    return [`${track.spriteBase}_run_1.png`, `${track.spriteBase}_run_2.png`];
  }, [track.id, track.spriteBase]);

  React.useEffect(() => {
    if (!running || pose !== "run") return;
    const id = setInterval(() => {
      setFrame((f) => (f + 1) % runFrames.length);
    }, 160);
    return () => clearInterval(id);
  }, [running, pose, runFrames.length]);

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
          running && "animate-hamster-stride",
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
      onError={() => setImgFailed(true)}
      className={cn(
        "object-contain select-none shrink-0 drop-shadow-[0_2px_0_rgba(11,13,20,0.45)]",
        dims,
        running && "animate-hamster-stride",
        className
      )}
    />
  );
}
