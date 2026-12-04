"use client";

import * as React from "react";
import { PackageOpen, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import { playJackpotChime, playTickSound } from "@/lib/sound";

export function BailoutModal({
  open,
  onOpenChange,
  onSpin,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSpin: () => Promise<{ coins: number; caption: string }>;
}) {
  const [spinning, setSpinning] = React.useState(false);
  const [rollingCoins, setRollingCoins] = React.useState<number>(20);
  const [result, setResult] = React.useState<{
    coins: number;
    caption: string;
  } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const spinIntervalRef = React.useRef<ReturnType<typeof setInterval> | null>(null);
  const spinDelayTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const mountedRef = React.useRef(true);
  const spinSessionRef = React.useRef(0);

  const clearSpinTimers = React.useCallback(() => {
    if (spinIntervalRef.current) {
      clearInterval(spinIntervalRef.current);
      spinIntervalRef.current = null;
    }
    if (spinDelayTimerRef.current) {
      clearTimeout(spinDelayTimerRef.current);
      spinDelayTimerRef.current = null;
    }
  }, []);

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      spinSessionRef.current += 1;
      clearSpinTimers();
    };
  }, [clearSpinTimers]);

  React.useEffect(() => {
    if (!open) {
      spinSessionRef.current += 1;
      clearSpinTimers();
      setSpinning(false);
    }
  }, [open, clearSpinTimers]);

  const handleSpin = async () => {
    if (spinning) return;
    const sessionId = ++spinSessionRef.current;
    clearSpinTimers();
    setSpinning(true);
    setError(null);

    spinIntervalRef.current = setInterval(() => {
      setRollingCoins(Math.floor(Math.random() * 16) + 15);
      playTickSound();
    }, 75);

    try {
      await new Promise<void>((resolve) => {
        spinDelayTimerRef.current = setTimeout(() => {
          spinDelayTimerRef.current = null;
          resolve();
        }, 650);
      });
      if (!mountedRef.current || spinSessionRef.current !== sessionId) return;
      const reward = await onSpin();
      if (!mountedRef.current || spinSessionRef.current !== sessionId) return;
      clearSpinTimers();
      playJackpotChime();
      setResult(reward);
    } catch (err) {
      if (!mountedRef.current || spinSessionRef.current !== sessionId) return;
      clearSpinTimers();
      setError(err instanceof Error ? err.message : "ไม่สามารถขอค่าขนมได้");
    } finally {
      if (mountedRef.current && spinSessionRef.current === sessionId) {
        clearSpinTimers();
        setSpinning(false);
      }
    }
  };

  const handleClose = () => {
    spinSessionRef.current += 1;
    clearSpinTimers();
    setSpinning(false);
    setResult(null);
    setError(null);
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleClose}>
      <DialogContent className="text-center">
        <div className="zzz-chamfer inline-flex items-center gap-1.5 bg-primary text-primary-foreground px-3 py-1 text-xs font-black italic uppercase mb-3">
          <PackageOpen className="h-3.5 w-3.5" />
          <span>Emergency Supply Drop</span>
        </div>

        <h3 className="text-xl font-black tracking-tight mb-2">
          ขอค่าขนมแม่ / เขย่าขวดเมล็ด
        </h3>
        <p className="text-sm text-muted-foreground mb-5">
          Coin หมดกระเป๋าแล้วไม่เป็นไร! เปิดกล่องสุ่มรับ 15–30 Coin ฟรีสำหรับแทงรอบนี้
        </p>

        {spinning && (
          <div className="rounded-lg border-2 border-primary bg-[#090a0d] p-4 mb-4">
            <div className="text-4xl font-black tabular-nums text-primary">
              +{rollingCoins} COIN
            </div>
            <p className="text-xs text-muted-foreground mt-1">กำลังสุ่มเสบียง...</p>
          </div>
        )}

        {result && !spinning ? (
          <div className="rounded-lg border-2 border-primary bg-primary/15 p-4 mb-4 animate-combo-slam">
            <div className="text-4xl font-black tabular-nums text-primary mb-1.5">
              +{result.coins} COIN
            </div>
            <p className="text-sm font-bold text-foreground">{result.caption}</p>
          </div>
        ) : null}

        {error ? (
          <p className="text-sm text-destructive mb-4">{error}</p>
        ) : null}

        {result ? (
          <Button className="w-full" size="lg" onClick={handleClose}>
            กลับไปลุยต่อ!
          </Button>
        ) : (
          <Button
            className="w-full"
            size="lg"
            status={spinning ? "loading" : "idle"}
            loadingText="SYNCING..."
            disabled={spinning}
            onClick={handleSpin}
          >
            <Sparkles className="h-4 w-4" />
            เปิดกล่องรับ 15–30 Coin ฟรี
          </Button>
        )}
      </DialogContent>
    </Dialog>
  );
}
