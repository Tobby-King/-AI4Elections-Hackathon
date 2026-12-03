/**
 * Line icons drawn in the spirit of SF Symbols (regular weight, rounded caps).
 * SF Symbols themselves are licensed for Apple platforms only, so these are originals.
 */
import type { CSSProperties } from "react";

export type IconName =
  | "seal" | "warning" | "clock" | "search" | "tray" | "arrowUp" | "bubble" | "phone" | "at" | "shield"
  | "list" | "doc" | "person" | "gear" | "chevron" | "xmark" | "sparkles" | "link" | "globe" | "lock"
  | "key" | "textSize" | "contrast" | "check" | "plus" | "chart" | "flame" | "pen" | "trash" | "copy"
  | "mic" | "speaker" | "stop" | "signal" | "people" | "info" | "eye" | "reply" | "repost" | "heart" | "cube" | "chain" | "logout" | "ellipsis" | "moon" | "radar" | "bell" | "graph" | "play" | "pause" | "external" | "image" | "refresh";

const P: Record<IconName, string> = {
  radar: "M12 21a9 9 0 110-18 9 9 0 010 18z M12 16.5a4.5 4.5 0 110-9 4.5 4.5 0 010 9z M12 12l6.4-6.4 M12 12h.1",
  bell: "M6 16.5V11a6 6 0 1112 0v5.5l1.5 2H4.5z M10 20.5a2 2 0 004 0",
  graph: "M6 7a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M18 9.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M8 21.5a2.5 2.5 0 100-5 2.5 2.5 0 000 5z M8.2 5.5l7.6 1.6 M6.6 6.8l1 9.9 M16.4 9l-6.6 8.4",
  play: "M7 4.5v15l12.5-7.5z",
  pause: "M7.5 5v14 M16.5 5v14",
  external: "M14 4h6v6 M20 4l-9 9 M18 14v5a1 1 0 01-1 1H5a1 1 0 01-1-1V7a1 1 0 011-1h5",
  image: "M4.5 4h15A1.5 1.5 0 0121 5.5v13a1.5 1.5 0 01-1.5 1.5h-15A1.5 1.5 0 013 18.5v-13A1.5 1.5 0 014.5 4z M3 16l5-5 4 4 3-3 6 6 M15.5 9.5a1.5 1.5 0 100-3 1.5 1.5 0 000 3z",
  refresh: "M20 11a8 8 0 10-2.3 5.7 M20 4.5V11h-6.5",
  seal: "M12 2.8l2.1 1.6 2.6-.3 1 2.4 2.4 1-.3 2.6L21.2 12l-1.6 2.1.3 2.6-2.4 1-1 2.4-2.6-.3L12 21.2l-2.1-1.6-2.6.3-1-2.4-2.4-1 .3-2.6L2.8 12l1.6-2.1-.3-2.6 2.4-1 1-2.4 2.6.3z M8.4 12.2l2.4 2.4 4.8-4.9",
  warning: "M12 3.5L2.6 19.6a1 1 0 00.9 1.4h17a1 1 0 00.9-1.4L12 3.5z M12 9.5v5 M12 17.6v.1",
  clock: "M12 21a9 9 0 110-18 9 9 0 010 18z M12 7v5l3.2 2",
  search: "M10.5 18a7.5 7.5 0 110-15 7.5 7.5 0 010 15z M16 16l5 5",
  tray: "M3 13.5l2.6-7.3A2 2 0 017.5 5h9a2 2 0 011.9 1.2L21 13.5V18a2 2 0 01-2 2H5a2 2 0 01-2-2v-4.5z M3 13.5h5l1.5 2.5h5l1.5-2.5h5",
  arrowUp: "M12 19V5 M6 11l6-6 6 6",
  bubble: "M4 5.5A2.5 2.5 0 016.5 3h11A2.5 2.5 0 0120 5.5v8a2.5 2.5 0 01-2.5 2.5H10l-4.5 4v-4H6.5A2.5 2.5 0 014 13.5z",
  phone: "M8 2.5h8a1.5 1.5 0 011.5 1.5v16a1.5 1.5 0 01-1.5 1.5H8A1.5 1.5 0 016.5 20V4A1.5 1.5 0 018 2.5z M10.5 18.5h3 M9.5 6h5v7h-5z",
  at: "M16 12a4 4 0 11-8 0 4 4 0 018 0zm0 0v1.5a2.5 2.5 0 005 0V12a9 9 0 10-3.5 7.1",
  shield: "M12 2.8l7.5 3v5.7c0 4.6-3.2 8.3-7.5 9.7-4.3-1.4-7.5-5.1-7.5-9.7V5.8z M8.8 12l2.3 2.3 4.2-4.5",
  list: "M9 6h11 M9 12h11 M9 18h11 M4.5 6h.1 M4.5 12h.1 M4.5 18h.1",
  doc: "M7 2.8h7l5 5v12.4A1.8 1.8 0 0117.2 22H7a1.8 1.8 0 01-1.8-1.8V4.6A1.8 1.8 0 017 2.8z M14 2.8V8h5 M8.5 13h7 M8.5 17h5",
  person: "M12 12a4 4 0 100-8 4 4 0 000 8z M4.5 20.5c.8-3.6 3.9-6 7.5-6s6.7 2.4 7.5 6",
  gear: "M12 15.2a3.2 3.2 0 100-6.4 3.2 3.2 0 000 6.4z M19.4 13.5l1.6 1.2-1.8 3.1-1.9-.6a7.4 7.4 0 01-1.7 1l-.4 2h-3.6l-.4-2a7.4 7.4 0 01-1.7-1l-1.9.6-1.8-3.1 1.6-1.2a7.6 7.6 0 010-2l-1.6-1.2 1.8-3.1 1.9.6a7.4 7.4 0 011.7-1l.4-2h3.6l.4 2a7.4 7.4 0 011.7 1l1.9-.6 1.8 3.1-1.6 1.2a7.6 7.6 0 010 2z",
  chevron: "M9 5l7 7-7 7",
  xmark: "M6 6l12 12 M18 6L6 18",
  sparkles: "M12 3l1.7 4.6L18 9.3l-4.3 1.7L12 15.6l-1.7-4.6L6 9.3l4.3-1.7z M18.5 15l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z M5.5 15.5l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z",
  link: "M10 14a4.5 4.5 0 006.4 0l3-3a4.5 4.5 0 00-6.4-6.4l-1.2 1.2 M14 10a4.5 4.5 0 00-6.4 0l-3 3a4.5 4.5 0 006.4 6.4l1.2-1.2",
  globe: "M12 21a9 9 0 110-18 9 9 0 010 18z M3 12h18 M12 3c2.5 2.6 3.7 5.6 3.7 9s-1.2 6.4-3.7 9c-2.5-2.6-3.7-5.6-3.7-9S9.5 5.6 12 3z",
  lock: "M6.5 10.5h11a1.5 1.5 0 011.5 1.5v7a1.5 1.5 0 01-1.5 1.5h-11A1.5 1.5 0 015 19v-7a1.5 1.5 0 011.5-1.5z M8 10.5V8a4 4 0 018 0v2.5",
  key: "M14.5 13.5a5 5 0 10-4.6-3.1L3 17.3V21h3.7v-2.2h2.2v-2.2h2.2l1.3-1.3a5 5 0 002.1.2z M16 8h.1",
  textSize: "M3 19l5-13 5 13 M4.8 14.5h6.4 M14 19l3.5-9 3.5 9 M15.2 16h4.6",
  contrast: "M12 21a9 9 0 110-18 9 9 0 010 18z M12 3v18",
  check: "M5 12.5l4.5 4.5L19 7.5",
  plus: "M12 5v14 M5 12h14",
  chart: "M4 20V10 M10 20V4 M16 20v-7 M22 20H2",
  flame: "M12 21c-3.9 0-7-2.8-7-6.5 0-3.3 2.4-5.4 3.8-7.6.3 1.9 1.3 3 2.4 3.6C11 7 12.5 4.6 14.8 3c-.4 3 1.2 4.8 2.6 6.6 1 1.3 1.6 2.9 1.6 4.9 0 3.7-3.1 6.5-7 6.5z",
  pen: "M4 20l1-4.5L16.5 4a2.1 2.1 0 013 3L8 18.5z M14 6.5l3.5 3.5",
  trash: "M4.5 6.5h15 M9.5 6.5V4.5h5v2 M6.5 6.5l1 13.5h9l1-13.5 M10 10.5v6 M14 10.5v6",
  copy: "M9 9h10.5v11.5H9z M15 9V3.5H4.5V15H9",
  speaker: "M4 9.5h3.5L12 5.5v13l-4.5-4H4z M15.5 9a4 4 0 010 6 M18 6.5a7.5 7.5 0 010 11",
  stop: "M7.5 6.5h9a1 1 0 011 1v9a1 1 0 01-1 1h-9a1 1 0 01-1-1v-9a1 1 0 011-1z",
  mic: "M12 3a3 3 0 013 3v6a3 3 0 01-6 0V6a3 3 0 013-3z M5.5 11a6.5 6.5 0 0013 0 M12 17.5V21 M8.5 21h7",
  signal: "M4 20v-3 M9 20v-7 M14 20V9 M19 20V4",
  people: "M9 11a3.5 3.5 0 100-7 3.5 3.5 0 000 7z M2.5 20c.6-3.4 3.3-5.5 6.5-5.5s5.9 2.1 6.5 5.5 M16 11a3 3 0 100-6 M17.5 14.6c2.2.5 3.6 2.4 4 5.4",
  info: "M12 21a9 9 0 110-18 9 9 0 010 18z M12 11v6 M12 7.5v.1",
  eye: "M2.5 12S6 5 12 5s9.5 7 9.5 7-3.5 7-9.5 7-9.5-7-9.5-7z M12 15a3 3 0 100-6 3 3 0 000 6z",
  reply: "M9.5 6L3.5 12l6 6 M4 12h9.5a7 7 0 017 7",
  repost: "M7 4L4 7l3 3 M4 7h11.5a4.5 4.5 0 014.5 4.5V12 M17 20l3-3-3-3 M20 17H8.5A4.5 4.5 0 014 12.5V12",
  heart: "M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0112 7.2a4.3 4.3 0 017.5 2.6C19.5 15.4 12 20 12 20z",
  cube: "M12 2.8l8 4.5v9.4l-8 4.5-8-4.5V7.3z M4 7.3l8 4.5 8-4.5 M12 11.8v9.4",
  chain: "M8 8.5h-.5a3.5 3.5 0 000 7H11 M16 8.5h.5a3.5 3.5 0 010 7H13 M9 12h6",
  logout: "M14 4h4.5A1.5 1.5 0 0120 5.5v13a1.5 1.5 0 01-1.5 1.5H14 M10 16l-4-4 4-4 M6 12h10",
  ellipsis: "M5.5 12h.1 M12 12h.1 M18.5 12h.1",
  moon: "M20 14.5A8 8 0 019.5 4a8 8 0 1010.5 10.5z",
};

export function Icon({ name, size = 22, stroke = 1.8, style, className, label }: { name: IconName; size?: number; stroke?: number; style?: CSSProperties; className?: string; label?: string }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "ellipsis" ? 3.2 : stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      style={style}
      className={className}
      role={label ? "img" : undefined}
      aria-label={label}
      aria-hidden={label ? undefined : true}
      focusable="false"
    >
      <path d={P[name]} />
    </svg>
  );
}

/**
 * The Tabbat mark: a lowercase t and b drawn in one even line, the t's
 * crossbar in blue. Use it bare wherever the logo appears in the interface;
 * the boxed version is only the app icon (public/icon.svg: favicon, home screen).
 */
export function TabbatMark({ size = 24, color = "currentColor", accent = "var(--tint)", title }: { size?: number; color?: string; accent?: string; title?: string }) {
  return (
    <svg width={size} height={size} viewBox="26 26 72 68" fill="none" role={title ? "img" : undefined} aria-label={title} aria-hidden={title ? undefined : true} focusable="false" style={{ flex: "none" }}>
      <g strokeLinecap="round" strokeLinejoin="round" strokeWidth={7.5} transform="translate(-1 2)">
        <path d="M43 30v43a13 13 0 0 0 13 13" style={{ stroke: color }} />
        <path d="M32 47h23" style={{ stroke: accent }} />
        <path d="M67 30v56" style={{ stroke: color }} />
        <circle cx="80" cy="73" r="13" style={{ stroke: color }} />
      </g>
    </svg>
  );
}
