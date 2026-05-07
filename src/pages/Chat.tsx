import { useState, useEffect, useCallback } from "react";
import UserSearchModal from "../components/UserSearchModal";
import * as API from "../api/whisperbox";
import {
  getPrivateKey,
  importPublicKey,
  loadSessionPrivateKey,
} from "../crypto/keyManager";
import { decryptMessage, encryptMessage } from "../crypto/messageEncryption";
import { useWebSocket } from "../hooks/usewebsockets";
import type { Message, User } from "../types";
import type { EncryptedPayload } from "../crypto/messageEncryption";
import MessageList from "../components/MessageList";
import MessageThread from "../components/MessageThread";

interface ChatProps {
  user: User;
  initialPeerId?: string | null;
  onBackToDashboard: () => void;
}

export default function Chat({
  user,
  initialPeerId = null,
  onBackToDashboard,
}: ChatProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [selectedPeerId, setSelectedPeerId] = useState<string | null>(null);
  const [peerUsernameById, setPeerUsernameById] = useState<
    Record<string, string>
  >({});
  const [extraPeers, setExtraPeers] = useState<
    Array<{ id: string; username: string; display_name?: string }>
  >([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [showSearch, setShowSearch] = useState(false);
  const [isMobile, setIsMobile] = useState(false);
  const [keysReady, setKeysReady] = useState(false);

  useEffect(() => {
    if (initialPeerId) {
      setSelectedPeerId(initialPeerId);
    }
  }, [initialPeerId]);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      await loadSessionPrivateKey(user.userId);
      if (!cancelled) {
        setKeysReady(true);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [user.userId]);

  useEffect(() => {
    const updateSize = () => setIsMobile(window.innerWidth < 900);
    updateSize();
    window.addEventListener("resize", updateSize);
    return () => window.removeEventListener("resize", updateSize);
  }, []);

  const getMessageUserId = (message: API.ApiMessage, key: "from" | "to") =>
    key === "from"
      ? ((
          message as API.ApiMessage & {
            fromUserId?: string;
            fromUsername?: string;
          }
        ).from_user_id ??
        (
          message as API.ApiMessage & {
            fromUserId?: string;
            fromUsername?: string;
          }
        ).fromUserId ??
        (
          message as API.ApiMessage & {
            fromUserId?: string;
            fromUsername?: string;
          }
        ).from ??
        (
          message as API.ApiMessage & {
            fromUserId?: string;
            fromUsername?: string;
          }
        ).fromUsername ??
        "")
      : ((
          message as API.ApiMessage & {
            toUserId?: string;
            toUsername?: string;
          }
        ).to_user_id ??
        (
          message as API.ApiMessage & {
            toUserId?: string;
            toUsername?: string;
          }
        ).toUserId ??
        (
          message as API.ApiMessage & {
            toUserId?: string;
            toUsername?: string;
          }
        ).to ??
        (
          message as API.ApiMessage & {
            toUserId?: string;
            toUsername?: string;
          }
        ).toUsername ??
        "");

  const getMessagePayload = (
    rawMsg: API.ApiMessage & {
      ciphertext?: string;
      encryptedKey?: string;
      encryptedKeyForSelf?: string;
      iv?: string;
    },
  ): API.MessagePayload | null => {
    if (rawMsg.payload) return rawMsg.payload;
    if (rawMsg.ciphertext && rawMsg.iv && rawMsg.encryptedKey) {
      return {
        ciphertext: rawMsg.ciphertext,
        iv: rawMsg.iv,
        encryptedKey: rawMsg.encryptedKey,
        encryptedKeyForSelf: rawMsg.encryptedKeyForSelf ?? rawMsg.encryptedKey,
      };
    }
    return null;
  };

  const buildMessage = useCallback(
    async (
      rawMsg: API.ApiMessage,
      usernameById: Map<string, string>,
      privateKey: CryptoKey | null,
    ): Promise<Message | null> => {
      const payload = getMessagePayload(
        rawMsg as API.ApiMessage & {
          ciphertext?: string;
          encryptedKey?: string;
          encryptedKeyForSelf?: string;
          iv?: string;
        },
      );

      if (!payload) {
        console.warn("Skipping malformed message without payload:", rawMsg);
        return null;
      }

      const fromUserId = getMessageUserId(rawMsg, "from");
      const toUserId = getMessageUserId(rawMsg, "to");
      const senderUsername =
        fromUserId === user.userId
          ? user.username
          : (usernameById.get(fromUserId) ?? fromUserId.substring(0, 8));
      const recipientUsername =
        toUserId === user.userId
          ? user.username
          : (usernameById.get(toUserId) ?? toUserId.substring(0, 8));

      const normalized: Message = {
        id: rawMsg.id,
        fromUserId,
        toUserId,
        sender: senderUsername,
        recipient: recipientUsername,
        // Also populate alternate field names so messageMatchesPeer matching works
        from: fromUserId,
        to: toUserId,
        fromUsername: senderUsername,
        toUsername: recipientUsername,
        ciphertext: payload.ciphertext,
        encrypted_key: payload.encryptedKey,
        iv: payload.iv,
        created_at: rawMsg.created_at,
      };

      // Try to decrypt if we have a private key
      if (privateKey) {
        try {
          const encryptedPayload: EncryptedPayload = {
            ciphertext: payload.ciphertext,
            encryptedKey: payload.encryptedKey,
            encryptedKeyForSelf: payload.encryptedKeyForSelf,
            iv: payload.iv,
          };

          const decrypted = await decryptMessage(
            encryptedPayload,
            privateKey,
            fromUserId === user.userId,
          );
          normalized.decrypted = decrypted;
        } catch (error) {
          console.error("Decryption failed:", error);
          normalized.decryptError = true;
        }
      }

      return normalized;
    },
    [user.userId, user.username],
  );

  const mergeMessages = useCallback(
    (existing: Message[], incoming: Message[]) => {
      const byId = new Map<string, Message>();
      for (const message of existing) byId.set(message.id, message);
      for (const message of incoming) byId.set(message.id, message);

      return Array.from(byId.values()).sort(
        (left, right) =>
          new Date(left.created_at).getTime() -
          new Date(right.created_at).getTime(),
      );
    },
    [],
  );

  const loadHistory = useCallback(async () => {
    setLoadingHistory(true);
    try {
      const conversations = await API.getConversations();
      const privateKey: CryptoKey | null =
        (await getPrivateKey(user.userId).catch(() => null)) ?? null;

      // Build maps of usernames and display names from conversation summaries
      const usernameById = new Map<string, string>();
      const displayById = new Map<string, string>();
      const initialExtraPeers: Array<{
        id: string;
        username: string;
        display_name?: string;
      }> = [];

      for (const conversation of conversations) {
        usernameById.set(conversation.user_id, conversation.username);
        if (conversation.display_name) {
          displayById.set(conversation.user_id, conversation.display_name);
        }
        initialExtraPeers.push({
          id: conversation.user_id,
          username: conversation.username,
          display_name: conversation.display_name,
        });
      }

      setPeerUsernameById(Object.fromEntries(usernameById.entries()));
      // seed extraPeers so MessageList can show nicer display names immediately
      setExtraPeers((current) => {
        // merge without duplicates
        const byId = new Map(current.map((p) => [p.id, p]));
        for (const p of initialExtraPeers) byId.set(p.id, p);
        return Array.from(byId.values());
      });

      const allMessages = await Promise.all(
        conversations.map((conversation) =>
          API.getConversationMessages(conversation.user_id),
        ),
      );

      // Properly await all decryption promises
      const history = await Promise.all(
        allMessages
          .flat()
          .map((rawMsg) => buildMessage(rawMsg, usernameById, privateKey)),
      );

      setMessages((current) =>
        mergeMessages(
          current,
          history.filter((message): message is Message => message !== null),
        ),
      );
    } catch (error) {
      console.error("Failed to load history:", error);
    } finally {
      setLoadingHistory(false);
    }
  }, [buildMessage, mergeMessages, user.userId]);

  // Add incoming message from WebSocket
  const handleIncomingMessage = useCallback(
    async (rawMsg: API.ApiMessage) => {
      const privateKey: CryptoKey | null =
        (await getPrivateKey(user.userId).catch(() => null)) ?? null;

      const usernameById = new Map<string, string>(
        Object.entries(peerUsernameById).map(([k, v]) => [k, v]),
      );
      const message = await buildMessage(rawMsg, usernameById, privateKey);

      if (!message) return;

      // If sender/recipient is unknown, try to fetch profile to obtain display_name
      const otherPeerId =
        message.fromUserId === user.userId
          ? message.toUserId
          : message.fromUserId;

      const havePeer =
        peerUsernameById[otherPeerId] ||
        extraPeers.some((p) => p.id === otherPeerId);

      if (!havePeer) {
        try {
          // API.getUserByUsername accepts either username or id path segment
          const profile = await API.getUserByUsername(otherPeerId);
          if (profile) {
            setPeerUsernameById((current) => ({
              ...current,
              [profile.id]: profile.username,
            }));
            setExtraPeers((current) =>
              current.some((p) => p.id === profile.id)
                ? current
                : [
                    ...current,
                    {
                      id: profile.id,
                      username: profile.username,
                      display_name: profile.display_name,
                    },
                  ],
            );
          }
        } catch (err) {
          // ignore profile fetch failures
        }
      }

      setMessages((prev) =>
        prev.some((messageItem) => messageItem.id === rawMsg.id)
          ? prev
          : mergeMessages(prev, [message]),
      );
    },
    [buildMessage, mergeMessages, user.userId, peerUsernameById, extraPeers],
  );

  // WebSocket connection for real-time delivery
  const { status: wsStatus } = useWebSocket({
    token: user.token,
    onMessage: handleIncomingMessage,
  });

  // Fallback: Poll for new messages if selected (in case WebSocket fails)
  // This ensures messages appear within 2-3 seconds even without WebSocket
  useEffect(() => {
    if (!keysReady || !selectedPeerId) return;

    const pollMessages = async () => {
      try {
        const rawMsgs = await API.getConversationMessages(selectedPeerId);
        const privateKey: CryptoKey | null =
          (await getPrivateKey(user.userId).catch(() => null)) ?? null;
        const usernameById = new Map<string, string>([
          [selectedPeerId, peerUsernameById[selectedPeerId] || ""],
        ]);

        const freshMessages = await Promise.all(
          rawMsgs.map((msg) => buildMessage(msg, usernameById, privateKey)),
        );

        setMessages((current) =>
          mergeMessages(
            current,
            freshMessages.filter((m): m is Message => m !== null),
          ),
        );
      } catch (error) {
        // Silently fail - polling is just a fallback
        console.debug("Message poll failed (this is ok):", error);
      }
    };

    // Poll every 2 seconds when a conversation is active
    const pollInterval = setInterval(pollMessages, 2000);
    return () => clearInterval(pollInterval);
  }, [
    keysReady,
    selectedPeerId,
    user.userId,
    peerUsernameById,
    buildMessage,
    mergeMessages,
  ]);

  // Load persisted messages (sent + received) from localStorage on mount
  useEffect(() => {
    const stored = localStorage.getItem(`whisperbox-messages-${user.userId}`);
    if (stored) {
      try {
        const persisted = JSON.parse(stored) as Message[];
        setMessages(persisted);
      } catch {
        // ignore parse errors
      }
    }
  }, [user.userId]);

  // Load server history on mount so network requests appear and conversations are populated.
  useEffect(() => {
    if (!keysReady) return;
    void loadHistory();
  }, [keysReady, loadHistory]);

  // Persist messages whenever they change
  useEffect(() => {
    try {
      localStorage.setItem(
        `whisperbox-messages-${user.userId}`,
        JSON.stringify(messages),
      );
    } catch {
      // ignore storage errors
    }
  }, [messages, user.userId]);

  // Add message when user sends
  const addSentMessage = useCallback(
    (msg: Message) => {
      setMessages((prev) => mergeMessages(prev, [msg]));
    },
    [mergeMessages],
  );

  const replaceMessage = useCallback(
    (messageId: string, nextMessage: Message) => {
      setMessages((prev) => {
        const withoutOld = prev.filter((message) => message.id !== messageId);
        return mergeMessages(withoutOld, [nextMessage]);
      });
    },
    [mergeMessages],
  );

  const getPeerUsername = useCallback(
    (peerId: string): string => {
      const fromKnown = peerUsernameById[peerId];
      if (fromKnown) return fromKnown;
      const fromExtra = extraPeers.find((peer) => peer.id === peerId)?.username;
      if (fromExtra) return fromExtra;
      return peerId.substring(0, 8);
    },
    [extraPeers, peerUsernameById],
  );

  const getPeerDisplayName = useCallback(
    (peerId: string): string | undefined =>
      extraPeers.find((peer) => peer.id === peerId)?.display_name,
    [extraPeers],
  );

  const messageMatchesPeer = useCallback(
    (message: Message, peerId: string): boolean => {
      // A message belongs to a peer conversation if:
      // - current user sent it to the peer, OR
      // - the peer sent it to the current user
      const isFromCurrentUserToPeer =
        message.fromUserId === user.userId && message.toUserId === peerId;
      const isFromPeerToCurrentUser =
        message.fromUserId === peerId && message.toUserId === user.userId;

      return isFromCurrentUserToPeer || isFromPeerToCurrentUser;
    },
    [user.userId],
  );

  const handleSendToSelectedPeer = useCallback(
    async (text: string) => {
      if (!selectedPeerId) return;

      const tempId = `pending-${Date.now()}`;
      const peerUsername = getPeerUsername(selectedPeerId);
      const optimisticMessage: Message = {
        id: tempId,
        fromUserId: user.userId,
        toUserId: selectedPeerId,
        sender: user.username,
        recipient: peerUsername,
        // Add all possible field names for consistency
        from: user.userId,
        to: selectedPeerId,
        fromUsername: user.username,
        toUsername: peerUsername,
        ciphertext: text,
        encrypted_key: "",
        iv: "",
        created_at: new Date().toISOString(),
        decrypted: text,
        pending: true,
      };

      addSentMessage(optimisticMessage);

      const recipientPubKeyB64 = await API.getUserPublicKey(selectedPeerId);
      const recipientPubKey = await importPublicKey(recipientPubKeyB64);
      const senderPubKeyB64 = await API.getUserPublicKey(user.userId);
      const senderPubKey = await importPublicKey(senderPubKeyB64);

      const payload = await encryptMessage(
        text,
        recipientPubKey as CryptoKey,
        senderPubKey as CryptoKey,
      );

      const response = await API.sendMessage(
        selectedPeerId,
        payload.ciphertext,
        payload.iv,
        payload.encryptedKey,
        payload.encryptedKeyForSelf,
      );

      const peerUsernameAfterSend = getPeerUsername(selectedPeerId);
      const sentMessage: Message = {
        id: response.id || tempId,
        fromUserId: user.userId,
        toUserId: selectedPeerId,
        sender: user.username,
        recipient: peerUsernameAfterSend,
        // Add all possible field names for consistency
        from: user.userId,
        to: selectedPeerId,
        fromUsername: user.username,
        toUsername: peerUsernameAfterSend,
        ciphertext: payload.ciphertext,
        encrypted_key: payload.encryptedKey,
        iv: payload.iv,
        created_at: new Date().toISOString(),
        decrypted: text,
      };

      replaceMessage(tempId, sentMessage);
    },
    [
      addSentMessage,
      getPeerUsername,
      replaceMessage,
      selectedPeerId,
      user.userId,
      user.username,
    ],
  );

  // Get all messages in the current conversation
  const activeThreadMessages = selectedPeerId
    ? messages.filter((message) => messageMatchesPeer(message, selectedPeerId))
    : [];

  const selectedPeerUsername = selectedPeerId
    ? getPeerUsername(selectedPeerId)
    : "";

  // Left Panel - Message List
  const listPanel = (
    <div className="chat-left-panel">
      {/* Header */}
      <div className="chat-list-header">
        <button onClick={onBackToDashboard} className="chat-back-btn">
          ← Dashboard
        </button>
        <h2 className="chat-list-title">Messages</h2>
        <button
          onClick={() => setShowSearch(true)}
          className="chat-new-msg-btn"
          title="New message"
        >
          ✎
        </button>
      </div>

      {/* Empty State */}
      {/* {loadingHistory && messages.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center text-gray-500 text-center px-5">
          <p className="text-base">Loading...</p>
        </div>
      )} */}

      {!loadingHistory && messages.length === 0 && (
        <div className="flex-1 flex flex-col items-center justify-center text-gray-500 text-center px-5">
          <p className="text-base">No messages yet.</p>
          <p className="text-xs text-gray-400 mt-2">
            Search for a user or wait for incoming messages.
          </p>
        </div>
      )}

      {/* Message List */}
      <div className="chat-message-list-container">
        <MessageList
          messages={messages}
          selectedPeerId={selectedPeerId}
          onSelect={setSelectedPeerId}
          currentUserId={user.userId}
          extraPeers={extraPeers}
        />
      </div>
    </div>
  );

  // Right Panel - Message Thread
  const threadPanel = selectedPeerId ? (
    <div className="chat-right-panel">
      {/* Mobile Back Button */}
      {isMobile && (
        <div className="chat-mobile-header">
          <button
            onClick={() => setSelectedPeerId(null)}
            className="chat-mobile-back"
          >
            ← Back
          </button>
          <span className="text-sm font-semibold text-gray-900">
            Conversation
          </span>
          <span className="w-20" />
        </div>
      )}
      <MessageThread
        messages={activeThreadMessages}
        currentUser={user}
        peerUsername={selectedPeerUsername}
        onSendMessage={handleSendToSelectedPeer}
        isDecrypting={false}
      />
    </div>
  ) : (
    <div className="chat-no-selection">
      <div className="text-center">
        <div className="text-6xl mb-4">💬</div>
        <p className="text-gray-600 mb-2">
          To send a new message, click the message button.
        </p>
        <p className="text-gray-500 mb-4">
          Select a conversation to load the thread here.
        </p>
        <button
          onClick={() => setShowSearch(true)}
          className="chat-btn-primary"
        >
          Start a conversation
        </button>
      </div>
    </div>
  );

  return (
    <div className="chat-container">
      {/* Render layout based on screen size and selection */}
      {isMobile ? (
        selectedPeerId ? (
          threadPanel
        ) : (
          listPanel
        )
      ) : (
        <>
          {listPanel}
          {threadPanel}
        </>
      )}

      {/* User Search Modal */}
      {showSearch && (
        <UserSearchModal
          user={user}
          onClose={() => setShowSearch(false)}
          onSelectUser={(profile) => {
            setPeerUsernameById((current) => ({
              ...current,
              [profile.id]: profile.username,
            }));
            setExtraPeers((current) =>
              current.some((peer) => peer.id === profile.id)
                ? current
                : [
                    ...current,
                    {
                      id: profile.id,
                      username: profile.username,
                      display_name: profile.display_name,
                    },
                  ],
            );
            setSelectedPeerId(profile.id);
            setShowSearch(false);
          }}
        />
      )}
    </div>
  );
}
