import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded-md border-2 border-[#050608] px-2 py-0.5 text-xs font-black italic tracking-tight shadow-[2px_2px_0px_#050608] transition-colors duration-100",
  {
    variants: {
      variant: {
        default: "bg-secondary text-secondary-foreground",
        gold: "bg-primary text-primary-foreground",
        success: "bg-success text-success-foreground",
        destructive: "bg-destructive text-destructive-foreground",
        outline: "bg-background text-foreground border-[#2b3040] shadow-none not-italic",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({ className, variant, ...props }: BadgeProps) {
  return (
    <span className={cn(badgeVariants({ variant }), className)} {...props} />
  );
}
