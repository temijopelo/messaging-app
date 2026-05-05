// src/components/MessageItem.tsx

import { useState } from "react";
import type { CSSProperties } from "react";
import LockBadge from "./LockBadge";
import { colors } from "../styles";
import { Message } from "../types";

interface MessageItemProps {
  message: Message;
  currentUser: string;
}

function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function MessageItem({
  message: msg,
  currentUser,
}: MessageItemProps) {
  const [open, setOpen] = useState(false);
  const isSent = msg.sender === currentUser;
  const peer = isSent ? `→ @${msg.recipient}` : `@${msg.sender}`;

  return (
    <div
      style={{
        ...styles.row,
        background: open ? colors.bgHover : "transparent",
      }}
      onClick={() => setOpen((o) => !o)}
      role="button"
      aria-expanded={open}
    >
      {/* ── Summary row ── */}
      <div style={styles.meta}>
        <span style={styles.sender}>{peer}</span>
        <LockBadge size="sm" />
        <span style={styles.time}>{formatDate(msg.created_at)}</span>
        <span
          style={{
            ...styles.chevron,
            transform: open ? "rotate(90deg)" : "none",
          }}
        >
          ›
        </span>
      </div>

      {/* ── Expanded body ── */}
      {open && (
        <div style={styles.body}>
          {msg.decryptError ? (
            <DecryptError />
          ) : (
            <p style={styles.bodyText}>{msg.decrypted}</p>
          )}

          <div style={styles.footer}>
            <span style={styles.ciphertextHint}>
              Stored on server: {msg.ciphertext.slice(0, 40)}…
            </span>
          </div>
        </div>
      )}
    </div>
  );
}

function DecryptError() {
  return (
    <div style={styles.decryptError}>
      ⚠ Could not decrypt — this message was encrypted for a different key.
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  row: {
    padding: "14px 16px",
    borderRadius: 10,
    border: `1px solid ${colors.border}`,
    cursor: "pointer",
    transition: "background 0.15s",
    userSelect: "none",
  },
  meta: {
    display: "flex",
    alignItems: "center",
    gap: 10,
  },
  sender: {
    fontSize: 14,
    fontWeight: 500,
    color: colors.text,
    flex: 1,
  },
  time: {
    fontSize: 12,
    color: colors.textFaint,
  },
  chevron: {
    fontSize: 18,
    color: colors.textGhost,
    transition: "transform 0.2s",
    lineHeight: 1,
  },
  body: {
    marginTop: 12,
    paddingTop: 12,
    borderTop: `1px solid ${colors.border}`,
  },
  bodyText: {
    fontSize: 14,
    lineHeight: 1.65,
    color: "#ccc",
    margin: 0,
  },
  footer: {
    marginTop: 10,
  },
  ciphertextHint: {
    fontSize: 11,
    color: colors.textGhost,
    fontFamily: "monospace",
    wordBreak: "break-all",
  },
  decryptError: {
    color: colors.red,
    fontSize: 13,
    lineHeight: 1.5,
  },
};
