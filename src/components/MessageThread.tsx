import { FormEvent, useEffect, useRef, useState } from "react";
import type { Message, User } from "../types";
import LockBadge from "./LockBadge";

interface MessageThreadProps {
  messages: Message[];
  currentUser: User;
  peerUsername: string;
  onSendMessage: (text: string) => Promise<void>;
  isDecrypting?: boolean;
}

export default function MessageThread({
  messages,
  currentUser,
  peerUsername,
  onSendMessage,
  isDecrypting = false,
}: MessageThreadProps) {
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [sendError, setSendError] = useState("");
  const messagesContainerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!messagesContainerRef.current) return;
    messagesContainerRef.current.scrollTop =
      messagesContainerRef.current.scrollHeight;
  }, [messages.length]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const text = draft.trim();
    if (!text || sending) return;

    setSending(true);
    setSendError("");
    try {
      await onSendMessage(text);
      setDraft("");
    } catch (error) {
      setSendError(error instanceof Error ? error.message : "Failed to send");
    } finally {
      setSending(false);
    }
  }

  return (
    <div className="message-thread">
      {/* Header showing peer */}
      <div className="message-thread-header">
        <div>
          <h3 className="message-thread-peer">@{peerUsername}</h3>
          <p className="message-thread-status">Conversation</p>
        </div>
        <LockBadge size="sm" label="E2EE" />
      </div>

      {/* Messages */}
      <div className="message-thread-content" ref={messagesContainerRef}>
        {messages.length === 0 ? (
          <div className="message-thread-empty">
            <p>No messages yet</p>
          </div>
        ) : (
          messages.map((msg) => {
            const isSent = msg.sender === currentUser.username;
            const displayText =
              msg.decrypted ?? (isDecrypting ? "[decrypting…]" : "[encrypted]");

            return (
              <div
                key={msg.id}
                className={`message-bubble ${isSent ? "sent" : "received"}`}
              >
                <div
                  className={`message-bubble-content ${
                    msg.decryptError ? "error" : ""
                  }`}
                >
                  {msg.decryptError ? (
                    <div className="text-red-500 text-sm">
                      ⚠ Could not decrypt — encrypted with different key
                    </div>
                  ) : (
                    <p className="message-text">{displayText}</p>
                  )}

                  <div className="message-bubble-footer">
                    <small className="message-time">
                      {new Date(msg.created_at).toLocaleString()}
                    </small>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      <form className="message-thread-composer" onSubmit={handleSubmit}>
        {sendError && <p className="message-thread-send-error">{sendError}</p>}
        <div className="message-thread-composer-row">
          <input
            className="message-thread-input"
            placeholder={`Message @${peerUsername}`}
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            disabled={sending}
          />
          <button
            type="submit"
            className="message-thread-send"
            disabled={sending || !draft.trim()}
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </div>
      </form>
    </div>
  );
}
