import type { HTMLAttributes } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors",
  {
    variants: {
      variant: {
        default: "border-[color:var(--accent-deep)] bg-[rgba(55,220,242,0.08)] text-[color:var(--accent)]",
        amber: "border-[#8a5a1e] bg-[rgba(255,180,92,0.1)] text-[#ffbc8a]",
        rose: "border-[#7a3a3a] bg-[rgba(255,139,139,0.1)] text-[#ff9d9d]",
        mint: "border-[#2a7a5e] bg-[rgba(87,217,163,0.1)] text-[#57d9a3]",
        gray: "border-[#3a5568] bg-[rgba(20,44,66,0.6)] text-[#9db2c2]",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

export interface BadgeProps extends HTMLAttributes<HTMLDivElement>, VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
