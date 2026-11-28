import type { SVGProps } from "react";

export type IconName =
  | "flow"
  | "plus"
  | "filter"
  | "transform"
  | "http"
  | "menu"
  | "close"
  | "copy"
  | "eye"
  | "eye-off";

export function Icon({
  name,
  className = "h-4 w-4",
}: {
  name: IconName;
  className?: string;
}) {
  const props: SVGProps<SVGSVGElement> = {
    className,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": true,
  };

  switch (name) {
    case "flow":
      return (
        <svg {...props}>
          <path d="M6 7h12M6 12h8M6 17h10" />
          <circle cx="18" cy="12" r="1.25" fill="currentColor" stroke="none" />
        </svg>
      );
    case "plus":
      return (
        <svg {...props}>
          <path d="M12 5v14M5 12h14" />
        </svg>
      );
    case "filter":
      return (
        <svg {...props}>
          <path d="M4 6h16l-6 7v5l-4-2v-3L4 6z" />
        </svg>
      );
    case "transform":
      return (
        <svg {...props}>
          <path d="M7 7h4v4H7zM13 13h4v4h-4z" />
          <path d="M11 9h2a3 3 0 0 1 3 3v1" />
        </svg>
      );
    case "http":
      return (
        <svg {...props}>
          <path d="M8 12h8M13 9l3 3-3 3M4 7.5A7.5 7.5 0 0 1 12 4a7.5 7.5 0 0 1 8 8 7.5 7.5 0 0 1-8 8 7.5 7.5 0 0 1-8-8" />
        </svg>
      );
    case "menu":
      return (
        <svg {...props}>
          <path d="M4 7h16M4 12h16M4 17h16" />
        </svg>
      );
    case "close":
      return (
        <svg {...props}>
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      );
    case "copy":
      return (
        <svg {...props}>
          <rect x="8" y="8" width="11" height="11" rx="2" />
          <path d="M5 15V5h10" />
        </svg>
      );
    case "eye":
      return (
        <svg {...props}>
          <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6S2 12 2 12z" />
          <circle cx="12" cy="12" r="2.5" />
        </svg>
      );
    case "eye-off":
      return (
        <svg {...props}>
          <path d="M4 5l16 14" />
          <path d="M9.5 9.7A3 3 0 0 0 12 15a3 3 0 0 0 2.4-1.2M6.2 7.4C3.8 9 2 12 2 12s3.5 6 10 6c1.6 0 3-.4 4.2-1M10 6.2A10 10 0 0 1 12 6c6.5 0 10 6 10 6a16 16 0 0 1-2.2 2.8" />
        </svg>
      );
  }
}
