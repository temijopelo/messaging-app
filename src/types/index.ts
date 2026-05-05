// src/types/index.ts

export interface User {
  userId: string; // UUID from server
  username: string;
  displayName?: string;
  token: string;
}

export interface Message {
  id: string;
  sender: string;
  recipient: string;
  ciphertext: string;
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

export interface EncryptedMessagePayload {
  ciphertext: string;
  iv: string;
  encryptedKey: string; // For recipient
  encryptedKeyForSelf: string; // For sender's own reading
}
