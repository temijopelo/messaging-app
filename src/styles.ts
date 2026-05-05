import type { CSSProperties } from "react";

// ─── Design Tokens ─────────────────────────────────────────────────────────

export const colors = {
  bg: "#0a0a0f",
  bgSurface: "rgba(255,255,255,0.03)",
  bgHover: "rgba(255,255,255,0.06)",
  border: "rgba(255,255,255,0.08)",
  borderStrong: "rgba(255,255,255,0.15)",
  text: "#e8e8f0",
  textMuted: "#888",
  textDim: "#666",
  textFaint: "#555",
  textGhost: "#444",
  green: "#22c582",
  greenBg: "rgba(34,197,130,0.08)",
  greenBorder: "rgba(34,197,130,0.2)",
  greenBgHover: "rgba(34,197,130,0.15)",
  red: "#f87171",
  redBg: "rgba(220,50,50,0.15)",
  redBorder: "rgba(220,50,50,0.25)",
};

// ─── Reusable style objects ─────────────────────────────────────────────────

export const shared: Record<string, CSSProperties> = {
  input: {
    width: "100%",
    padding: "10px 14px",
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    background: "rgba(255,255,255,0.04)",
    color: colors.text,
    fontSize: 14,
    marginBottom: 12,
    boxSizing: "border-box",
    outline: "none",
    fontFamily: "inherit",
  },
  primaryBtn: {
    width: "100%",
    padding: "12px",
    borderRadius: 8,
    border: "none",
    background: "linear-gradient(135deg, #22c582, #16a367)",
    color: "#fff",
    fontSize: 14,
    fontWeight: 600,
    cursor: "pointer",
    marginTop: 4,
    letterSpacing: "-0.01em",
    fontFamily: "inherit",
  },
  label: {
    display: "block",
    fontSize: 12,
    color: colors.textDim,
    marginBottom: 6,
    fontWeight: 500,
    letterSpacing: "0.04em",
    textTransform: "uppercase",
  },
  card: {
    background: colors.bgSurface,
    border: `1px solid ${colors.border}`,
    borderRadius: 16,
    padding: "28px 32px",
  },
};
