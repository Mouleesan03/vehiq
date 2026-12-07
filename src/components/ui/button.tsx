import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "pressable inline-flex select-none items-center justify-center gap-2 whitespace-nowrap rounded-2xl font-semibold disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-5 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        primary:
          "bg-accent text-accent-fg shadow-[0_8px_24px_-10px_var(--accent-glow)] hover:brightness-110",
        secondary: "bg-surface-2 text-fg hover:brightness-105",
        outline: "border border-border bg-surface text-fg",
        ghost: "text-fg hover:bg-surface-2",
        danger: "bg-danger text-white",
        "danger-soft": "bg-danger/10 text-danger",
      },
      size: {
        default: "h-12 px-5 text-[15px]",
        lg: "h-14 px-6 text-base",
        sm: "h-10 px-4 text-sm",
        icon: "size-12",
      },
    },
    defaultVariants: { variant: "primary", size: "default" },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  ),
);
Button.displayName = "Button";
