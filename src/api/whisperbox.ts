// src/api/whisperbox.ts
import axios from "axios";

const api = axios.create({
  baseURL: "https://whisperbox.koyeb.app",
  headers: { "Content-Type": "application/json" },
});

// Attach JWT to every request if available
api.interceptors.request.use((config) => {
  const token = sessionStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Types ───────────────────────────────────────────────────────────────────

export interface RegisterRequest {
  username: string;
  display_name: string;
  password: string;
  public_key: string; // base64 RSA-OAEP public key
  wrapped_private_key: string; // base64 AES-KW blob
  pbkdf2_salt: string; // base64 128-bit salt
}

export interface LoginRequest {
  username: string;
  password: string;
}

export interface LoginResponse {
  token: string;
  user_id: string; // Note: UUID string, not number
  username: string;
  display_name: string;
}

export interface MessagePayload {
  ciphertext: string; // base64 AES-GCM ciphertext
  iv: string; // base64 96-bit IV
  encryptedKey: string; // base64 RSA-OAEP key for recipient
  encryptedKeyForSelf: string; // base64 RSA-OAEP key for sender
}

export interface SendMessageRequest {
  to: string; // UUID of recipient
  payload: MessagePayload;
}

export interface Conversation {
  id: string;
  participants: string[];
  last_message?: string;
  last_message_time?: string;
}

export interface Message {
  id: string;
  from: string;
  to: string;
  payload: MessagePayload;
  created_at: string;
}

// ─── Auth ───────────────────────────────────────────────────────────────────

export async function register(
  username: string,
  displayName: string,
  password: string,
  publicKey: string,
  wrappedPrivateKey: string,
  pbkdf2Salt: string,
) {
  const res = await api.post("/auth/register", {
    username,
    display_name: displayName,
    password,
    public_key: publicKey,
    wrapped_private_key: wrappedPrivateKey,
    pbkdf2_salt: pbkdf2Salt,
  });
  return res.data; // Returns { token, user_id, username, display_name }
}

export async function login(
  username: string,
  password: string,
): Promise<LoginResponse> {
  const res = await api.post("/auth/login", { username, password });
  return res.data; // Returns { token, user_id, username, display_name }
}

// ─── Users / Keys ────────────────────────────────────────────────────────────

export async function getUserPublicKey(userId: string): Promise<string> {
  const res = await api.get(`/users/${userId}/public-key`);
  return res.data.public_key;
}

export async function getUserByUsername(username: string) {
  const res = await api.get(`/users/${username}`);
  return res.data;
}

// ─── Messages ────────────────────────────────────────────────────────────────

export async function sendMessage(
  recipientId: string, // UUID, not username
  ciphertext: string,
  iv: string,
  encryptedKey: string, // For recipient
  encryptedKeyForSelf: string, // For sender's own storage
) {
  const res = await api.post("/messages", {
    to: recipientId,
    payload: {
      ciphertext,
      iv,
      encryptedKey,
      encryptedKeyForSelf,
    },
  });
  return res.data;
}

// Get all conversations for current user
export async function getConversations(): Promise<Conversation[]> {
  const res = await api.get("/conversations");
  return res.data;
}

// Get messages in a specific conversation
export async function getConversationMessages(
  userId: string,
): Promise<Message[]> {
  const res = await api.get(`/conversations/${userId}/messages`);
  return res.data;
}

// Legacy message endpoint (if still available)
export async function getAllMessages() {
  const res = await api.get("/messages");
  return res.data;
}

export async function getMessages() {
  return getAllMessages();
}

export async function getMessage(id: string) {
  const res = await api.get(`/messages/${id}`);
  return res.data;
}

// ─── Key Management Helpers ─────────────────────────────────────────────────

export async function updatePublicKey(
  publicKey: string,
  wrappedPrivateKey: string,
  pbkdf2Salt: string,
) {
  const res = await api.put("/users/me/public-key", {
    public_key: publicKey,
    wrapped_private_key: wrappedPrivateKey,
    pbkdf2_salt: pbkdf2Salt,
  });
  return res.data;
}
