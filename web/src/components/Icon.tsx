import type { ReactNode } from "react";

export type IconName =
  | "home" | "edit" | "tools" | "builds" | "settings" | "collapse" | "expand" | "star" | "search"
  | "gear" | "crank" | "wheel" | "dyno" | "piston" | "train" | "reverse";

// Drawn on a 24-unit grid with a round 1.8 stroke, so they take the text colour and the selected tint.
const shapes: Record<IconName, ReactNode> = {
  home: <path d="M3 11l9-8 9 8M5 10v10h5v-6h4v6h5V10" />,
  edit: <path d="M4 20h4L19 9l-4-4L4 16v4zM13 7l4 4" />,
  tools: <path d="M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z" />,
  builds: <path d="M6 3h12v18l-6-4-6 4z" />,
  settings: <><path d="M4 7h7.5M16.5 7H20M4 17h1.5M10.5 17H20" /><circle cx="14" cy="7" r="2.5" /><circle cx="8" cy="17" r="2.5" /></>,
  collapse: <path d="M15 6l-6 6 6 6" />,
  expand: <path d="M9 6l6 6-6 6" />,
  star: <path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z" />,
  search: <><circle cx="10.5" cy="10.5" r="6.5" /><path d="M15.5 15.5L21 21" /></>,
  gear: <><circle cx="12" cy="12" r="6" /><circle cx="12" cy="12" r="2.2" /><path d="M12 2.5v3.5M12 18v3.5M2.5 12H6M18 12h3.5M5.3 5.3l2.5 2.5M16.2 16.2l2.5 2.5M18.7 5.3l-2.5 2.5M7.8 16.2l-2.5 2.5" /></>,
  crank: <path d="M3 14h4V8h4v8h4V8h4v6h2" />,
  wheel: <><circle cx="12" cy="12" r="9" /><circle cx="12" cy="12" r="2" /><path d="M12 3v7M12 14v7M3 12h7M14 12h7" /></>,
  dyno: <path d="M4 4v16h16M7 15c3-1 3-8 6-8s2 6 6 7" />,
  piston: <><path d="M7 3h10v9H7zM12 12v5" /><circle cx="12" cy="19.5" r="1.8" /></>,
  train: <><circle cx="8" cy="14" r="4.5" /><circle cx="17" cy="8" r="3" /></>,
  reverse: <path d="M4 8h13l-3-3M20 16H7l3 3" />,
};

export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg className="icon" width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {shapes[name]}
    </svg>
  );
}
