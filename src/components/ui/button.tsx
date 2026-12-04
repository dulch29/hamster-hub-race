"use client";

import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { Check } from "lucide-react";
import { playUiSnap } from "@/lib/sound";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "group zzz-btn relative inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-black tracking-tight transition-[transform,opacity,background-color,border-color] duration-100 ease-out focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 cursor-pointer border-2 border-[#050608] shadow-[4px_4px_0px_#050608] hover:-translate-y-[2px] hover:shadow-[4px_6px_0px_#050608] active:translate-x-[3px] active:translate-y-[3px] active:shadow-[1px_1px_0px_#050608]",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground hover:bg-[#f7c93b]",
        secondary:
          "bg-secondary text-secondary-foreground hover:bg-accent border-[#2b3040]",
        outline:
          "bg-card text-foreground hover:bg-accent border-[#2b3040]",
        ghost:
          "border-transparent shadow-none hover:translate-y-0 hover:shadow-none active:translate-x-0 active:translate-y-0 active:shadow-none text-muted-foreground hover:bg-accent hover:text-foreground",
        destructive:
          "bg-destructive text-destructive-foreground hover:bg-destructive/90",
      },
      size: {
        default: "h-10 px-4 py-2",
        sm: "h-8 px-3 text-xs",
        lg: "h-12 px-6 text-base",
        icon: "h-9 w-9",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  status?: "idle" | "loading" | "success";
  loadingText?: string;
  successText?: string;
  sound?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  (
    {
      className,
      variant,
      size,
      status = "idle",
      loadingText = "SYNCING...",
      successText = "DONE",
      sound = true,
      disabled,
      onClick,
      children,
      ...props
    },
    ref
  ) => {
    const isLoading = status === "loading";
    const isSuccess = status === "success";
    const isDisabled = Boolean(disabled || isLoading);

    const handleClick = (e: React.MouseEvent<HTMLButtonElement>) => {
      if (isDisabled) return;
      if (sound) {
        playUiSnap();
      }
      onClick?.(e);
    };

    return (
      <button
        ref={ref}
        disabled={isDisabled}
        aria-busy={isLoading ? true : props["aria-busy"]}
        onClick={handleClick}
        className={cn(buttonVariants({ variant, size, className }))}
        {...props}
      >
        {variant !== "ghost" && status === "idle" && (
          <span
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-[inherit]"
          >
            <span className="zzz-zap-layer absolute inset-0 bg-white/15" />
            <span className="zzz-glint-layer absolute inset-y-[-25%] left-0 w-10 bg-white/30" />
          </span>
        )}
        {isLoading ? (
          <span className="inline-flex items-center justify-center gap-2">
            <svg
              viewBox="0 0 24 24"
              className="h-4 w-4 shrink-0 animate-zzz-disc-spin"
              fill="none"
              aria-hidden="true"
            >
              <circle
                cx="12"
                cy="12"
                r="9.5"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeDasharray="40 16"
              />
              <circle cx="12" cy="12" r="3" fill="currentColor" />
            </svg>
            {size !== "icon" && <span>{loadingText}</span>}
          </span>
        ) : isSuccess ? (
          <span className="inline-flex items-center justify-center gap-1.5 animate-combo-slam">
            <Check className="h-4 w-4 shrink-0 stroke-[3]" aria-hidden="true" />
            {size !== "icon" && <span>{successText}</span>}
          </span>
        ) : (
          children
        )}
      </button>
    );
  }
);
Button.displayName = "Button";

export { buttonVariants };
