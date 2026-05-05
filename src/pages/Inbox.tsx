// src/pages/Inbox.tsx

import { useState, useEffect, useCallback } from "react";
import type { CSSProperties } from "react";
import MessageItem from "../components/MessageItem";
import { colors } from "../styles";
import * as API from "../api/whisperbox";
import { getPrivateKey } from "../crypto/keyManager";
import { decryptMessage } from "../crypto/messageEncryption";
import type { Message, User } from "../types";
import type { EncryptedPayload } from "../crypto/messageEncryption";

interface InboxProps {
  user: User;
}

export default function Inbox({ user }: InboxProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const loadMessages = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const raw = await API.getMessages();
      const privateKey = await getPrivateKey(user.userId);

      const decrypted = await Promise.all(
        raw.map(async (msg: Message): Promise<Message> => {
          // Sent messages: show as "[sent]" — we didn't encrypt for ourselves
          if (msg.sender === user.username || !privateKey) {
            return { ...msg, decrypted: "[sent]" };
          }
          try {
            const payload: EncryptedPayload = {
              ciphertext: msg.ciphertext,
              encryptedKey: msg.encrypted_key,
              iv: msg.iv,
            };
            const text = await decryptMessage(payload, privateKey);
            return { ...msg, decrypted: text };
          } catch {
            return { ...msg, decryptError: true };
          }
        }),
      );

      setMessages(decrypted);
    } catch {
      setError("Failed to load messages. Please try again.");
    } finally {
      setLoading(false);
    }
  }, [user.username, user.userId]);

  // Load on mount
  useEffect(() => {
    void loadMessages();
  }, [loadMessages]);

  return (
    <div style={styles.wrap}>
      {/* ── Header ── */}
      <div style={styles.header}>
        <h2 style={styles.title}>Inbox</h2>
        <button
          style={styles.refreshBtn}
          onClick={loadMessages}
          disabled={loading}
          aria-label="Refresh messages"
        >
          {loading ? "…" : "↻ Refresh"}
        </button>
      </div>

      {/* ── States ── */}
      {error && <div style={styles.errorBox}>{error}</div>}

      {!loading && !error && messages.length === 0 && (
        <div style={styles.empty}>
          <p>🔒 Your inbox is empty.</p>
          <p style={{ fontSize: 13, color: colors.textFaint, marginTop: 6 }}>
            Messages you receive will appear here, decrypted locally in your
            browser.
          </p>
        </div>
      )}

      {loading && messages.length === 0 && (
        <div style={styles.empty}>
          <p style={{ color: colors.textFaint }}>Loading messages…</p>
        </div>
      )}

      {/* ── Message list ── */}
      <div style={styles.list}>
        {messages.map((msg) => (
          <MessageItem key={msg.id} message={msg} currentUser={user.username} />
        ))}
      </div>
    </div>
  );
}

const styles: Record<string, CSSProperties> = {
  wrap: { width: "100%" },
  header: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 20,
  },
  title: {
    fontSize: 20,
    fontWeight: 600,
    margin: 0,
    letterSpacing: "-0.02em",
    color: colors.text,
  },
  refreshBtn: {
    padding: "6px 14px",
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    background: "transparent",
    color: colors.textMuted,
    fontSize: 13,
    cursor: "pointer",
    fontFamily: "inherit",
  },
  errorBox: {
    padding: "10px 14px",
    borderRadius: 8,
    background: colors.redBg,
    border: `1px solid ${colors.redBorder}`,
    color: colors.red,
    fontSize: 13,
    marginBottom: 16,
  },
  empty: {
    textAlign: "center",
    color: colors.textFaint,
    padding: "60px 0",
    fontSize: 15,
  },
  list: {
    display: "flex",
    flexDirection: "column",
    gap: 6,
  },
};
