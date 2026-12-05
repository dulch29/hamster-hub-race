"use client";

import * as React from "react";
import { playWarpInSound } from "@/lib/sound";

export function TicketBadge({ source = "admin", count = 1, size = "sm", celebrate = true, overlay = false }: {
  source?: "top15" | "admin";
  count?: number;
  size?: "sm" | "lg";
  celebrate?: boolean;
  overlay?: boolean;
}) {
  const previous = React.useRef(count);
  const timer = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const [awarded, setAwarded] = React.useState(false);
  React.useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  React.useEffect(() => {
    const increased = count > previous.current;
    previous.current = count;
    if (!increased || !celebrate) {
      if (count <= 0) setAwarded(false);
      return;
    }
    setAwarded(true);
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) playWarpInSound();
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setAwarded(false), 1150);
  }, [count, celebrate]);

  if (count <= 0) return null;
  const title = source === "top15" ? "HamVillage Ticket · Top 15" : "HamVillage Ticket · Admin";
  return (
    <>
      <span title={title} aria-label={`${title}${count > 1 ? ` ×${count}` : ""}`} className={`inline-flex shrink-0 items-center gap-1 ${awarded ? "ticket-award" : ""}`}>
        <img src={`/sprites/tickets/ticket_gold${size === "sm" ? "_sm" : ""}.png`} alt="HamVillage Ticket" width={size === "sm" ? 48 : 256} height={size === "sm" ? 36 : 192} className={size === "sm" ? "h-8 w-11 object-contain" : "h-auto w-64"} />
        {count > 1 && <span className="text-xs font-black tabular-nums">×{count}</span>}
        {source === "admin" && <span className="text-[10px] text-muted-foreground">Admin</span>}
      </span>
      {awarded && overlay && (
        <div role="status" className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center">
          <div className="ticket-award relative flex flex-col items-center">
            <div className="relative w-64 sm:w-80">
              <img src="/sprites/tickets/ticket_gold.png" alt="HamVillage Ticket" width={320} height={240} className="ticket-shine h-auto w-full" />
              <span aria-hidden="true" className="ticket-sweep absolute inset-0" />
            </div>
            <span className="rounded bg-black/85 px-3 py-1 text-sm font-bold text-amber-200">HamVillage Ticket!</span>
          </div>
        </div>
      )}
    </>
  );
}
