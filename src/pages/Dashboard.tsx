import { useState, useEffect } from "react";
import * as API from "../api/whisperbox";
import UserSearchModal from "../components/UserSearchModal";
import type { User } from "../types";
import { getPrivateKey } from "../crypto/keyManager";
import { decryptMessage } from "../crypto/messageEncryption";
import type { EncryptedPayload } from "../crypto/messageEncryption";

interface DashboardProps {
  user: User;
  onNavigateToChat: (userId: string) => void;
}

interface ConversationSummary {
  otherId: string;
  otherUsername: string;
  lastMessage: string;
  lastMessageTime: string;
  lastMessageDecrypted?: string;
  unreadCount: number;
}

export default function Dashboard({ user, onNavigateToChat }: DashboardProps) {
  const [conversations, setConversations] = useState<ConversationSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSearch, setShowSearch] = useState(false);
  const [searchTerm, setSearchTerm] = useState("");

  useEffect(() => {
    const loadConversations = async () => {
      setLoading(true);
      try {
        const convs = await API.getConversations();
        const privateKey: CryptoKey | null =
          (await getPrivateKey(user.userId).catch(() => null)) ?? null;

        // Get last message for each conversation
        const summaries = await Promise.all(
          convs.map(async (conv) => {
            const messages = await API.getConversationMessages(conv.user_id);
            const lastMsg = messages[messages.length - 1];

            let lastDecrypted = lastMsg?.payload?.ciphertext
              ? "[encrypted]"
              : "No messages yet";
            if (lastMsg && privateKey && lastMsg.payload?.ciphertext) {
              try {
                const payload: EncryptedPayload = {
                  ciphertext: lastMsg.payload.ciphertext,
                  encryptedKey: lastMsg.payload.encryptedKey,
                  encryptedKeyForSelf: lastMsg.payload.encryptedKeyForSelf,
                  iv: lastMsg.payload.iv,
                };
                const fromUserId = lastMsg.from_user_id ?? lastMsg.from ?? "";
                lastDecrypted = await decryptMessage(
                  payload,
                  privateKey,
                  fromUserId === user.userId,
                );
              } catch (e) {
                lastDecrypted = "[Could not decrypt]";
              }
            }

            return {
              otherId: conv.user_id,
              otherUsername: conv.username,
              lastMessage: lastMsg?.payload?.ciphertext
                ? "[encrypted]"
                : "No messages yet",
              lastMessageTime: lastMsg?.created_at ?? new Date().toISOString(),
              lastMessageDecrypted: lastDecrypted,
              unreadCount: 0, // Would need backend support
            };
          }),
        );

        // Sort by last message time (newest first)
        summaries.sort(
          (a, b) =>
            new Date(b.lastMessageTime).getTime() -
            new Date(a.lastMessageTime).getTime(),
        );

        setConversations(summaries);
      } catch (error) {
        console.error("Failed to load conversations:", error);
      } finally {
        setLoading(false);
      }
    };

    void loadConversations();
  }, [user.userId]);

  function formatTime(iso: string): string {
    const date = new Date(iso);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

    if (diffDays === 0) {
      return date.toLocaleTimeString("en-US", {
        hour: "2-digit",
        minute: "2-digit",
      });
    } else if (diffDays === 1) {
      return "Yesterday";
    } else if (diffDays < 7) {
      return date.toLocaleDateString("en-US", { weekday: "short" });
    } else {
      return date.toLocaleDateString("en-US", {
        month: "short",
        day: "numeric",
      });
    }
  }

  function truncateText(text: string, length: number = 50): string {
    return text.length > length ? text.substring(0, length) + "…" : text;
  }

  return (
    <div className="dashboard">
      {/* Header */}
      <div className="dashboard-left-panel">
        <div className="dashboard-header">
          <div className="dashboard-header-top">
            <button
              onClick={() => setShowSearch(true)}
              className="dashboard-new-btn"
            >
              + New Message
            </button>
          </div>

          {/* Search Box */}
          <div className="dashboard-search">
            <input
              type="text"
              placeholder="Search conversations..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="dashboard-search-input"
            />
          </div>
        </div>

        {/* Conversations List */}
        <div className="dashboard-content">
          {loading ? (
            <div className="dashboard-empty">
              <p className="dashboard-empty-title">Loading conversations...</p>
            </div>
          ) : conversations.length === 0 ? (
            <div className="dashboard-empty">
              <p className="dashboard-empty-title">No conversations yet</p>
              <p className="dashboard-empty-subtitle">
                Start a new conversation to get chatting
              </p>
              <button
                onClick={() => setShowSearch(true)}
                className="dashboard-empty-btn"
              >
                Start Conversation
              </button>
            </div>
          ) : (
            <div>
              {conversations
                .filter((conv) =>
                  conv.otherUsername
                    .toLowerCase()
                    .includes(searchTerm.toLowerCase()),
                )
                .map((conv) => (
                  <div
                    key={conv.otherId}
                    onClick={() => onNavigateToChat(conv.otherId)}
                    className="dashboard-conv-item"
                  >
                    <div className="dashboard-conv-header">
                      <h3 className="dashboard-conv-name">
                        @{conv.otherUsername}
                      </h3>
                      <span className="dashboard-conv-time">
                        {formatTime(conv.lastMessageTime)}
                      </span>
                    </div>
                    <p className="dashboard-conv-preview">
                      {truncateText(conv.lastMessageDecrypted || "[encrypted]")}
                    </p>
                  </div>
                ))}
            </div>
          )}
        </div>
      </div>
      {/* when i user logs in this should appear */}
      <div className="dashboard-right-panel">
        <h2>Welcome, @{user.username}!</h2>
        <p>This is your dashboard. Your conversations will appear here.</p>
      </div>

      {/* User Search Modal */}
      {showSearch && (
        <UserSearchModal
          user={user}
          onClose={() => setShowSearch(false)}
          onSelectUser={(profile) => {
            setShowSearch(false);
            onNavigateToChat(profile.id);
          }}
        />
      )}
    </div>
  );
}
