import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-lg text-sm font-medium transition-[background,color,border,box-shadow,transform] duration-150 disabled:pointer-events-none disabled:opacity-50 active:scale-[0.98] [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-[linear-gradient(100deg,#22d3ee_0%,#60a5fa_55%,#a78bfa_100%)] font-semibold text-[#04102b] shadow-[0_0_0_1px_rgba(255,255,255,0.25)_inset,0_10px_30px_-8px_rgba(34,211,238,0.65)] hover:brightness-110",
        secondary: "glass text-fg hover:border-line-strong hover:bg-white/[0.06]",
        ghost: "text-fg-2 hover:text-fg hover:bg-white/[0.04]",
        outline: "border border-cyan/40 bg-white/[0.03] text-fg backdrop-blur hover:bg-white/[0.07] hover:border-cyan/70",
        danger: "bg-critical/15 text-critical border border-critical/30 hover:bg-critical/25",
        link: "text-indigo-soft underline-offset-4 hover:underline px-0",
      },
      size: { sm: "h-8 px-3 text-xs", md: "h-9 px-4", lg: "h-11 px-5 text-[15px]", icon: "h-9 w-9" },
    },
    defaultVariants: { variant: "primary", size: "md" },
  },
);

export type ButtonProps = React.ButtonHTMLAttributes<HTMLButtonElement> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(({ className, variant, size, asChild, ...props }, ref) => {
  const Comp = asChild ? Slot : "button";
  return <Comp ref={ref} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
});
Button.displayName = "Button";
