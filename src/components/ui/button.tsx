import * as React from "react";
import { Slot } from "@radix-ui/react-slot";
import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-md text-sm font-semibold cursor-pointer transition-colors duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus disabled:pointer-events-none disabled:opacity-50 disabled:cursor-not-allowed [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default:
          "bg-primary text-primary-foreground shadow-[var(--shadow-card)] hover:bg-primary-deep",
        destructive: "bg-destructive text-destructive-foreground shadow-sm hover:bg-destructive/90",
        outline:
          "border border-border-strong bg-surface shadow-sm hover:bg-primary-soft hover:text-primary",
        secondary: "bg-secondary text-secondary-foreground shadow-sm hover:bg-secondary/80",
        ghost: "hover:bg-primary-soft hover:text-primary",
        link: "text-primary underline-offset-4 hover:underline",
        // Gold carries navy text: #C9962F with #081628 is 6.82:1.
        accent: "bg-accent text-accent-foreground shadow-[var(--shadow-card)] hover:bg-[#F6D98A]",
        emerald:
          "bg-emerald text-emerald-foreground shadow-[var(--shadow-card)] hover:bg-emerald/90 active:scale-[0.98] transition-all",
        glass:
          "bg-primary-foreground/10 text-primary-foreground border border-primary-foreground/20 backdrop-blur hover:bg-primary-foreground/20",
        pill: "rounded-full border border-border bg-card text-muted-foreground hover:text-foreground hover:border-primary/40",
        pillActive:
          "rounded-full border border-primary bg-primary text-primary-foreground shadow-[var(--shadow-card)]",
        soft: "bg-primary-soft text-primary hover:bg-primary-soft/70",
      },
      size: {
        default: "h-11 px-4 py-2 sm:h-10",
        sm: "h-9 rounded-md px-3 text-xs sm:h-8",
        lg: "h-12 rounded-lg px-6 text-base",
        icon: "size-11 sm:size-10",
        xl: "h-12 rounded-lg px-5 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>, VariantProps<typeof buttonVariants> {
  asChild?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, asChild = false, ...props }, ref) => {
    const Comp = asChild ? Slot : "button";
    return (
      <Comp className={cn(buttonVariants({ variant, size, className }))} ref={ref} {...props} />
    );
  },
);
Button.displayName = "Button";

export { Button, buttonVariants };
