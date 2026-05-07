// src/components/MessageList.tsx
import { Message } from "../types";

interface MessageListProps {
  messages: Message[];
  selectedPeerId: string | null;
  onSelect: (peerId: string) => void;
  currentUserId: string;
  extraPeers?: Array<{ id: string; username: string; display_name?: string }>;
}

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

function truncateText(text: string | undefined, length: number = 40): string {
  if (!text) return "";
  return text.length > length ? text.substring(0, length) + "…" : text;
}

export default function MessageList({
  messages,
  selectedPeerId,
  onSelect,
  currentUserId,
  extraPeers = [],
}: MessageListProps) {
  // build a quick lookup for extra peers (from search results / profiles)
  const extraMap = new Map<
    string,
    { username: string; display_name?: string }
  >();
  for (const p of extraPeers as Array<{
    id: string;
    username: string;
    display_name?: string;
  }>) {
    extraMap.set(p.id, { username: p.username, display_name: p.display_name });
  }
  const conversationMap = new Map<
    string,
    { peerId: string; peerName: string; lastMessage?: Message }
  >();

  for (const msg of messages) {
    const isSent = msg.fromUserId === currentUserId;
    const peerId = isSent ? msg.toUserId : msg.fromUserId;
    const peerName = isSent ? msg.recipient : msg.sender;
    const existing = conversationMap.get(peerId);

    if (
      !existing ||
      new Date(msg.created_at).getTime() >
        new Date(existing.lastMessage?.created_at ?? 0).getTime()
    ) {
      conversationMap.set(peerId, { peerId, peerName, lastMessage: msg });
    }
  }

  for (const peer of extraPeers) {
    if (!conversationMap.has(peer.id)) {
      conversationMap.set(peer.id, {
        peerId: peer.id,
        peerName: peer.username,
      });
    }
  }

  const conversations = Array.from(conversationMap.values()).sort((a, b) => {
    const aTime = new Date(a.lastMessage?.created_at ?? 0).getTime();
    const bTime = new Date(b.lastMessage?.created_at ?? 0).getTime();
    return bTime - aTime;
  });

  return (
    <div className="chat-list">
      {conversations.map((conversation) => {
        const preview = truncateText(
          conversation.lastMessage?.decrypted ||
            (conversation.lastMessage ? "[encrypted]" : "No messages yet"),
        );
        const isSelected = selectedPeerId === conversation.peerId;

        return (
          <div
            key={conversation.peerId}
            onClick={() => onSelect(conversation.peerId)}
            className={`chat-list-item ${isSelected ? "selected" : ""}`}
            role="button"
            tabIndex={0}
          >
            <div>
              <div className="chat-list-item-header">
                <span className="chat-list-item-peer">
                  {(() => {
                    const extra = extraMap.get(conversation.peerId);
                    if (extra?.display_name) return extra.display_name;
                    // fall back to username (without @) and then to stored peerName
                    return conversation.peerName?.startsWith("@")
                      ? conversation.peerName.slice(1)
                      : conversation.peerName;
                  })()}
                </span>
                <span className="chat-list-item-time">
                  {conversation.lastMessage
                    ? formatTime(conversation.lastMessage.created_at)
                    : ""}
                </span>
              </div>
              {extraMap.get(conversation.peerId)?.display_name ? (
                <p className="chat-list-item-preview">
                  @{conversation.peerName}
                </p>
              ) : (
                <p className="chat-list-item-preview">{preview}</p>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
