import { cva, type VariantProps } from "class-variance-authority";
import type { HTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

const glassCardVariants = cva("rounded-card transition-all", {
  variants: {
    variant: {
      dark: "glass-dark text-inkLight",
      light: "glass-light text-darkText",
    },
    interactive: {
      true: "glass-hover",
      false: "",
    },
    padding: {
      sm: "p-4",
      md: "p-6",
      lg: "p-8",
    },
  },
  defaultVariants: {
    variant: "dark",
    interactive: false,
    padding: "md",
  },
});

export interface GlassCardProps
  extends HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof glassCardVariants> {
  header?: ReactNode;
  footer?: ReactNode;
}

export function GlassCard({
  variant,
  interactive,
  padding,
  header,
  footer,
  className,
  children,
  ...props
}: GlassCardProps) {
  return (
    <div className={cn(glassCardVariants({ variant, interactive, padding }), className)} {...props}>
      {header ? <div className="mb-4">{header}</div> : null}
      <div className="min-w-0">{children}</div>
      {footer ? <div className="mt-5 pt-4 border-t border-[#B9D9CC]">{footer}</div> : null}
    </div>
  );
}
