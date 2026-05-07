// src/types/index.ts

export interface User {
  userId: string; // UUID from server
  username: string;
  displayName?: string;
  token: string;
}

export interface Message {
  id: string;
  fromUserId: string; // UUID
  toUserId: string; // UUID
  sender: string;
  recipient: string;
  ciphertext: string;
  text?: string;

  encrypted_key: string;
  iv: string;
  created_at: string;
  decrypted?: string;
  decryptError?: boolean;
  encryptedKey?: string;
  encryptedKeyForSelf?: string;
  from?: string;
  to?: string;
  fromUsername?: string;
  toUsername?: string;
  pending?: boolean; // optimistic send
  payload?: {
    ciphertext: string;
    iv: string;
    encryptedKey: string;
    encryptedKeyForSelf: string;
  };
}

export interface Conversation {
  id: string;
  participants: string[];
  lastMessage?: string;
  lastMessageTime?: string;
  otherUser?: {
    id: string;
    username: string;
    displayName?: string;
  };
}

export interface ConversationSummary {
  user_id: string;
  username: string;
  display_name: string;
  last_message_at: string | null;
}

export interface EncryptedMessagePayload {
  ciphertext: string;
  iv: string;
  encryptedKey: string; // For recipient
  encryptedKeyForSelf: string; // For sender's own reading
}

export interface SearchUser {
  id: string;
  username: string;
  display_name: string;
  public_key: string;
}
