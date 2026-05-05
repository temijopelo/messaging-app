// src/components/LockBadge.tsx

import type { CSSProperties } from "react";
import { colors } from "../styles";

type Size = "sm" | "md" | "lg";

interface LockBadgeProps {
  size?: Size;
  /** Show a pulsing animated dot instead of the lock emoji */
  animated?: boolean;
  label?: string;
}

const sizeMap: Record<Size, CSSProperties> = {
  sm: { fontSize: 10, padding: "2px 6px", borderRadius: 4 },
  md: { fontSize: 12, padding: "4px 10px", borderRadius: 6 },
  lg: { fontSize: 13, padding: "5px 12px", borderRadius: 8 },
};

const badgeBase: CSSProperties = {
  display: "inline-flex",
  alignItems: "center",
  gap: 5,
  background: colors.greenBg,
  color: colors.green,
  border: `1px solid ${colors.greenBorder}`,
  fontWeight: 500,
  whiteSpace: "nowrap",
  userSelect: "none",
};

const dotStyle: CSSProperties = {
  width: 7,
  height: 7,
  borderRadius: "50%",
  background: "#22c582",
  flexShrink: 0,
  animation: "wb-pulse 2s ease-in-out infinite",
};

// Inject the keyframe once
if (typeof document !== "undefined") {
  const id = "wb-lock-badge-styles";
  if (!document.getElementById(id)) {
    const style = document.createElement("style");
    style.id = id;
    style.textContent = `
      @keyframes wb-pulse {
        0%,100% { opacity: 1; }
        50%      { opacity: 0.35; }
      }
    `;
    document.head.appendChild(style);
  }
}

export default function LockBadge({
  size = "md",
  animated = false,
  label = "E2EE",
}: LockBadgeProps) {
  return (
    <span style={{ ...badgeBase, ...sizeMap[size] }}>
      {animated ? <span style={dotStyle} /> : "🔒"}
      {label}
    </span>
  );
}
