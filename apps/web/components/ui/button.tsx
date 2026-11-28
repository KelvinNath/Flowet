import type { ButtonHTMLAttributes } from "react";

type Variant = "primary" | "secondary" | "ghost" | "danger";

const variants: Record<Variant, string> = {
  primary:
    "border border-transparent bg-gradient-to-r from-brand to-brand-2 text-white shadow-sm hover:brightness-110",
  secondary: "border border-line bg-white text-ink shadow-sm hover:bg-canvas",
  ghost: "border border-transparent text-muted hover:bg-white hover:text-ink",
  danger: "border border-red-200 bg-white text-red-700 hover:bg-red-50",
};

export function buttonClass(variant: Variant = "secondary", className = ""): string {
  return [
    "inline-flex min-h-10 items-center justify-center gap-2 rounded-[10px] px-3.5 text-sm font-medium",
    "disabled:cursor-not-allowed disabled:opacity-50",
    variants[variant],
    className,
  ].join(" ");
}

export function Button({
  variant = "secondary",
  className,
  type = "button",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return <button type={type} className={buttonClass(variant, className)} {...props} />;
}
