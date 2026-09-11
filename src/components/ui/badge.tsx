import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-medium tracking-wide uppercase",
  {
    variants: {
      tone: {
        pass: "bg-ok/15 text-ok",
        fail: "bg-danger/15 text-danger",
        warn: "bg-warn/15 text-warn",
        skip: "bg-surface text-subtle",
        p0: "bg-danger/15 text-danger",
        p1: "bg-warn/15 text-warn",
        p2: "bg-surface text-muted",
        idle: "bg-surface text-muted",
      },
    },
    defaultVariants: { tone: "idle" },
  },
);

export function Badge({
  className,
  tone,
  ...props
}: HTMLAttributes<HTMLSpanElement> & VariantProps<typeof badgeVariants>) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}
