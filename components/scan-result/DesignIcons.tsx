import { rs } from "@/lib/hooks/use-responsive";
import React from "react";
import Svg, { Circle, Path } from "react-native-svg";

/** The line icons from the scan-result design (24px grid, 2px round stroke). */
const PATHS = {
  back: ["M15 5l-7 7 7 7"],
  bookmark: ["M6 4h12v17l-6-4-6 4z"],
  share: ["M12 3v12M7 8l5-5 5 5", "M5 14v5a1 1 0 001 1h12a1 1 0 001-1v-5"],
  scan: ["M4 8V5a1 1 0 011-1h3M16 4h3a1 1 0 011 1v3M20 16v3a1 1 0 01-1 1h-3M8 20H5a1 1 0 01-1-1v-3", "M7 12h10"],
  chevron: ["M9 6l6 6-6 6"],
  down: ["M6 9l6 6 6-6"],
  up: ["M6 15l6-6 6 6"],
  shield: ["M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z", "M8.5 12l2.5 2.5 4.5-5"],
  factory: ["M3 21V10l6 4V10l6 4V6l6 3v12z"],
  flask: ["M9 3h6M10 3v6l-5 9a2 2 0 002 3h10a2 2 0 002-3l-5-9V3"],
  salt: ["M8 8h8l-1 13H9z", "M9 8l1-5h4l1 5"],
  wheat: [
    "M12 21V9",
    "M12 13c-3 0-5-2-5-5 3 0 5 2 5 5zM12 13c3 0 5-2 5-5-3 0-5 2-5 5zM12 9c-2 0-3-2-3-4 2 0 3 2 3 4zM12 9c2 0 3-2 3-4-2 0-3 2-3 4z",
  ],
  cube: ["M12 3l8 4.5v9L12 21l-8-4.5v-9z", "M12 12l8-4.5M12 12v9M12 12L4 7.5"],
  drop: ["M12 3c4 5 6 8 6 11a6 6 0 01-12 0c0-3 2-6 6-11z"],
  arrow: ["M5 12h14M13 6l6 6-6 6"],
  bolt: ["M13 3L5 14h6l-1 7 8-11h-6z"],
  leaf: ["M5 19c0-8 6-14 15-14 0 9-6 15-14 15", "M5 19l7-7"],
  spark: ["M12 3v4M12 17v4M3 12h4M17 12h4M6 6l2.5 2.5M15.5 15.5L18 18M6 18l2.5-2.5M15.5 8.5L18 6"],
  alert: ["M12 3l10 18H2z", "M12 10v5M12 18h.01"],
  medal: ["M12 8.5a6 6 0 100 12 6 6 0 000-12z", "M8.5 9.8L6 3h4l2 4 2-4h4l-2.5 6.8"],
  home: ["M3 11l9-7 9 7v9a1 1 0 01-1 1h-5v-6H9v6H4a1 1 0 01-1-1z"],
  discover: ["M12 3a9 9 0 100 18 9 9 0 000-18z", "M15 9l-2 4-4 2 2-4z"],
  history: ["M12 3a9 9 0 100 18 9 9 0 000-18z", "M12 7v5l3 2"],
  profile: ["M12 4a4 4 0 100 8 4 4 0 000-8z", "M4 21c0-4 4-6 8-6s8 2 8 6"],
  check: ["M5 12.5l4.5 4.5L19 7"],
  x: ["M6 6l12 12M18 6L6 18"],
  refund: ["M4 7h13a3 3 0 010 6H7", "M8 3L4 7l4 4", "M4 17h16"],
  camera: ["M4 8h3l2-3h6l2 3h3v11H4z", "M12 9.5a3.5 3.5 0 100 7 3.5 3.5 0 000-7z"],
  cookie: ["M12 3a9 9 0 100 18 9 9 0 000-18z", "M9 9h.01M14 13h.01M10 15h.01"],
  box: ["M12 3l8 4.5v9L12 21l-8-4.5v-9z", "M4 7.5l8 4.5 8-4.5M12 12v9"],
  lock: ["M6 11h12v9H6z", "M8.5 11V8a3.5 3.5 0 017 0v3"],
} as const;

export type DesignIconName = keyof typeof PATHS | "check-circle";

export function DesignIcon({
  name,
  color,
  size = 20,
  strokeWidth = 2,
  fill = "none",
}: {
  name: DesignIconName;
  color: string;
  size?: number;
  strokeWidth?: number;
  /** Solid fill, for "on" states such as a saved bookmark. */
  fill?: string;
}) {
  return (
    <Svg width={rs(size)} height={rs(size)} viewBox="0 0 24 24" fill={fill} stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      {name === "check-circle" ? (
        <>
          <Circle cx={12} cy={12} r={9} />
          <Path d="M8 12.5l3 3 5-6" />
        </>
      ) : (
        PATHS[name].map((d) => <Path key={d} d={d} />)
      )}
    </Svg>
  );
}

/** Picks the design icon that best explains a health flag or ingredient point. */
export function iconForFlag(name: string, tone: "concern" | "positive"): DesignIconName {
  const n = name.toLowerCase();
  if (/additive|preservative|chemical|dye|color/.test(n)) return "flask";
  if (/process|nova|ultra/.test(n)) return "factory";
  if (/seed oil|oil|fat/.test(n)) return "drop";
  if (/sodium|salt/.test(n)) return "salt";
  if (/whole grain|grain|oat|wheat/.test(n)) return "wheat";
  if (/fiber|fibre|plant|natural|real food/.test(n)) return "leaf";
  if (/sugar|glyc|starch|blood/.test(n)) return "cube";
  if (/energy|crash/.test(n)) return "bolt";
  if (/skin/.test(n)) return "spark";
  if (/bloat|gut|digest/.test(n)) return "drop";
  if (/plastic|packag/.test(n)) return "cube";
  return tone === "concern" ? "alert" : "check-circle";
}
