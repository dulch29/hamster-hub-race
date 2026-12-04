"use client";

import * as React from "react";

export interface ZzzTransitionOverlayProps {
  active: boolean;
  label?: string;
  onMidpoint?: () => void;
  onComplete?: () => void;
}

export function ZzzTransitionOverlay({
  active,
  label = "HAMSTER HUB // ENTERING ARENA",
  onMidpoint,
  onComplete,
}: ZzzTransitionOverlayProps) {
  const onMidpointRef = React.useRef(onMidpoint);
  const onCompleteRef = React.useRef(onComplete);
  const midpointTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );
  const completeTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(
    null
  );

  React.useEffect(() => {
    onMidpointRef.current = onMidpoint;
    onCompleteRef.current = onComplete;
  }, [onMidpoint, onComplete]);

  React.useEffect(() => {
    const clearTimers = () => {
      if (midpointTimerRef.current !== null) {
        clearTimeout(midpointTimerRef.current);
        midpointTimerRef.current = null;
      }
      if (completeTimerRef.current !== null) {
        clearTimeout(completeTimerRef.current);
        completeTimerRef.current = null;
      }
    };

    clearTimers();
    if (!active) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      typeof window.matchMedia === "function" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const midpointDelay = prefersReducedMotion ? 0 : 300;
    const completeDelay = prefersReducedMotion ? 16 : 650;

    midpointTimerRef.current = setTimeout(() => {
      midpointTimerRef.current = null;
      onMidpointRef.current?.();
    }, midpointDelay);

    completeTimerRef.current = setTimeout(() => {
      completeTimerRef.current = null;
      onCompleteRef.current?.();
    }, completeDelay);

    return () => {
      clearTimers();
    };
  }, [active]);

  if (!active) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className="fixed inset-0 z-[80] pointer-events-none overflow-hidden flex items-center justify-center"
    >
      <div
        aria-hidden="true"
        className="animate-zzz-curtain absolute inset-y-0 -inset-x-[18%] bg-[#090a0d] border-x-4 border-primary zzz-stripes"
      />

      <div className="animate-zzz-emblem relative z-10 flex flex-col items-center gap-3 px-6">
        <div className="flex h-20 w-20 items-center justify-center rounded-full border-4 border-primary bg-[#111217] shadow-[4px_4px_0px_#050608]">
          <svg
            viewBox="0 0 48 48"
            className="h-12 w-12 text-primary animate-zzz-disc-spin"
            fill="none"
            aria-hidden="true"
          >
            <circle
              cx="24"
              cy="24"
              r="19"
              stroke="currentColor"
              strokeWidth="3.5"
              strokeDasharray="64 18 14 18"
            />
            <circle
              cx="24"
              cy="24"
              r="11"
              stroke="#f4f2ec"
              strokeWidth="2"
              strokeDasharray="24 10"
            />
            <circle cx="24" cy="24" r="4.5" fill="currentColor" />
          </svg>
        </div>
        <div className="zzz-chamfer border-2 border-primary bg-[#111217] px-5 py-2 text-xs sm:text-sm font-black italic tracking-wider uppercase text-primary shadow-[4px_4px_0px_#050608]">
          {label}
        </div>
      </div>
    </div>
  );
}
