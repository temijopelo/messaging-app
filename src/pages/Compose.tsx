// src/pages/Compose.tsx

import { useState } from "react";
import type { CSSProperties } from "react";
import LockBadge from "../components/LockBadge";
import { colors, shared } from "../styles";
import * as API from "../api/whisperbox";
import { importPublicKey } from "../crypto/keyManager";
import { encryptMessage } from "../crypto/messageEncryption";
import type { User } from "../types";

interface ComposeProps {
  user: User;
  onSent: () => void; // Navigate back to inbox after send
  onCancel: () => void;
}

type SendStatus = "idle" | "fetching-key" | "encrypting" | "sending" | "done";

export default function Compose({
  user: _user,
  onSent,
  onCancel,
}: ComposeProps) {
  const [recipient, setRecipient] = useState("");
  const [message, setMessage] = useState("");
  const [sendStatus, setSendStatus] = useState<SendStatus>("idle");
  const [error, setError] = useState("");

  const loading = sendStatus !== "idle" && sendStatus !== "done";
  const canSubmit = !loading && !!recipient.trim() && !!message.trim();

  const statusLabel: Record<SendStatus, string> = {
    idle: "Send encrypted",
    "fetching-key": "Fetching public key…",
    encrypting: "Encrypting…",
    sending: "Sending…",
    done: "Sent!",
  };

  async function handleSend() {
    if (!canSubmit) return;
    setError("");

    try {
      // 1. Resolve recipient username → UUID + public key
      setSendStatus("fetching-key");
      const recipientProfile = await API.getUserByUsername(recipient.trim());
      const recipientPubKeyB64 = await API.getUserPublicKey(
        recipientProfile.id,
      );
      const recipientPubKey = await importPublicKey(recipientPubKeyB64);

      // 2. Also get sender's own public key for encryptedKeyForSelf
      const senderPubKeyB64 = await API.getUserPublicKey(_user.userId); // user comes from props
      const senderPubKey = await importPublicKey(senderPubKeyB64);

      // 3. Encrypt message for recipient
      setSendStatus("encrypting");
      const payload = await encryptMessage(
        message,
        recipientPubKey as CryptoKey,
        senderPubKey as CryptoKey,
      );

      // 4. Also encrypt the same AES key for self (re-encrypt message for self)
      const payloadForSelf = await encryptMessage(
        message,
        senderPubKey as CryptoKey,
        senderPubKey as CryptoKey,
      );

      // 5. Post encrypted blob with correct recipient UUID
      setSendStatus("sending");
      await API.sendMessage(
        recipientProfile.id, // ← UUID, not username
        payload.ciphertext,
        payload.iv,
        payload.encryptedKey,
        payloadForSelf.encryptedKey, // ← encryptedKeyForSelf
      );

      setSendStatus("done");
      setTimeout(onSent, 800);
    } catch (e: unknown) {
      const err = e as {
        response?: { data?: { message?: string } };
        message?: string;
      };
      setError(
        err.response?.data?.message ?? err.message ?? "Failed to send message.",
      );
      setSendStatus("idle");
    }
  }
  return (
    <div style={styles.wrap}>
      <div style={shared.card}>
        {/* ── Header ── */}
        <div style={styles.header}>
          <h2 style={styles.title}>New encrypted message</h2>
          <LockBadge size="md" label="End-to-end encrypted" />
        </div>

        {error && <div style={styles.errorBox}>{error}</div>}

        {/* ── Recipient ── */}
        <label style={shared.label}>Recipient</label>
        <input
          style={shared.input}
          placeholder="Username (e.g. alice)"
          value={recipient}
          onChange={(e) => setRecipient(e.target.value)}
          disabled={loading}
          autoComplete="off"
        />

        {/* ── Message body ── */}
        <label style={shared.label}>Message</label>
        <textarea
          style={styles.textarea}
          placeholder="Write your message… Only the recipient can read this."
          value={message}
          onChange={(e) => setMessage(e.target.value)}
          disabled={loading}
          rows={6}
        />
        <div style={styles.charCount}>{message.length} chars</div>

        {/* ── Encryption note ── */}
        <div style={styles.infoBox}>
          Your message will be encrypted with <strong>AES-256-GCM</strong> in
          your browser before being sent. The server stores only ciphertext.
        </div>

        {/* ── Actions ── */}
        <div style={styles.actions}>
          <button
            style={styles.cancelBtn}
            onClick={onCancel}
            disabled={loading}
          >
            Cancel
          </button>
          <button
            style={{
              ...shared.primaryBtn,
              width: "auto",
              minWidth: 170,
              opacity: canSubmit ? 1 : 0.55,
            }}
            onClick={handleSend}
            disabled={!canSubmit}
          >
            {statusLabel[sendStatus]}
          </button>
        </div>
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
    marginBottom: 24,
    flexWrap: "wrap",
    gap: 8,
  },
  title: {
    fontSize: 18,
    fontWeight: 600,
    margin: 0,
    letterSpacing: "-0.02em",
    color: colors.text,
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
  textarea: {
    width: "100%",
    padding: "12px 14px",
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    background: "rgba(255,255,255,0.04)",
    color: colors.text,
    fontSize: 14,
    resize: "vertical",
    boxSizing: "border-box",
    outline: "none",
    fontFamily: "inherit",
    lineHeight: 1.6,
  },
  charCount: {
    fontSize: 11,
    color: colors.textGhost,
    textAlign: "right",
    marginTop: 4,
    marginBottom: 16,
  },
  infoBox: {
    padding: "10px 14px",
    borderRadius: 8,
    background: "rgba(255,255,255,0.03)",
    border: `1px solid ${colors.border}`,
    fontSize: 12,
    color: colors.textFaint,
    lineHeight: 1.6,
    marginBottom: 20,
  },
  actions: {
    display: "flex",
    gap: 12,
    justifyContent: "flex-end",
    flexWrap: "wrap",
  },
  cancelBtn: {
    padding: "10px 20px",
    borderRadius: 8,
    border: `1px solid ${colors.border}`,
    background: "transparent",
    color: colors.textMuted,
    fontSize: 14,
    cursor: "pointer",
    fontFamily: "inherit",
  },
};
