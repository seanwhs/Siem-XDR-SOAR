import { forwardRef, type InputHTMLAttributes } from "react";
import { cn } from "@/lib/utils";

const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(({ className, type, ...props }, ref) => (
  <input
    type={type}
    ref={ref}
    className={cn(
      "flex h-10 w-full rounded-lg border border-[color:var(--line)] bg-[rgba(11,28,44,0.8)] px-3 py-2 text-sm text-[#e6eef5] placeholder:text-[#6b8aa0] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[color:var(--accent)] disabled:opacity-50",
      className,
    )}
    {...props}
  />
));
Input.displayName = "Input";

export { Input };
