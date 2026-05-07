// src/api/whisperbox.ts
import axios from "axios";

const api = axios.create({
  baseURL: "https://whisperbox.koyeb.app",
  headers: { "Content-Type": "application/json" },
});

api.interceptors.request.use((config) => {
  const token =
    localStorage.getItem("token") ?? sessionStorage.getItem("token");
  if (token) config.headers.Authorization = `Bearer ${token}`;
  return config;
});

// ─── Response types (matching actual API response shape) ──────────────────────

export interface UserProfile {
  id: string; // UUID
  username: string;
  display_name: string;
  public_key: string;
  wrapped_private_key: string;
  pbkdf2_salt: string;
  created_at: string;
}

// Actual response from /auth/register and /auth/login
export interface AuthResponse {
  access_token: string; // ← NOT "token"
  refresh_token: string;
  token_type: string;
  expires_in: number;
  user: UserProfile; // ← nested under "user", id is user.id NOT user_id
}

export interface MessagePayload {
  ciphertext: string;
  iv: string;
  encryptedKey: string;
  encryptedKeyForSelf: string;
}

export interface ApiMessage {
  id: string;
  from_user_id: string;
  to_user_id: string;
  payload: MessagePayload;
  created_at: string;
  delivered?: boolean;
  // legacy / alternate keys from older responses
  from?: string;
  to?: string;
}

export interface Conversation {
  id: string;
  participants: string[];
  last_message?: string;
  last_message_time?: string;
}

export interface ConversationSummary {
  user_id: string;
  display_name: string;
  username: string;
  last_message_at: string | null;
}

// ─── Auth ─────────────────────────────────────────────────────────────────────

export async function register(
  username: string,
  displayName: string,
  password: string,
  publicKey: string,
  wrappedPrivateKey: string,
  pbkdf2Salt: string,
): Promise<AuthResponse> {
  const res = await api.post("/auth/register", {
    username,
    display_name: displayName,
    password,
    public_key: publicKey,
    wrapped_private_key: wrappedPrivateKey,
    pbkdf2_salt: pbkdf2Salt,
  });
  return res.data;
}

export async function login(
  username: string,
  password: string,
): Promise<AuthResponse> {
  const res = await api.post("/auth/login", { username, password });
  return res.data;
}

export async function refreshAccessToken(
  refreshToken: string,
): Promise<AuthResponse> {
  const res = await api.post("/auth/refresh", { refresh_token: refreshToken });
  return res.data;
}

// ─── Users ────────────────────────────────────────────────────────────────────

export async function getUserPublicKey(userId: string): Promise<string> {
  const res = await api.get(`/users/${userId}/public-key`);
  return res.data.public_key;
}

export async function getUserByUsername(
  username: string,
): Promise<UserProfile> {
  const res = await api.get(`/users/${username}`);
  return res.data;
}

export async function searchUsers(query: string): Promise<UserProfile[]> {
  const res = await api.get(`/users/search`, { params: { q: query } });
  // API may return array directly or { users: [...] }
  return Array.isArray(res.data) ? res.data : (res.data.users ?? []);
}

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

// ─── Messages ─────────────────────────────────────────────────────────────────

export async function sendMessage(
  recipientId: string,
  ciphertext: string,
  iv: string,
  encryptedKey: string,
  encryptedKeyForSelf: string,
) {
  const res = await api.post("/messages", {
    to: recipientId,
    payload: { ciphertext, iv, encryptedKey, encryptedKeyForSelf },
  });
  return res.data;
}

export interface ConversationSummary {
  user_id: string;
  display_name: string;
  username: string;
  last_message_at: string | null;
}
export async function getConversations(): Promise<ConversationSummary[]> {
  const res = await api.get("/conversations");
  return Array.isArray(res.data) ? res.data : (res.data.conversations ?? []);
}

export async function getConversationMessages(
  userId: string,
): Promise<ApiMessage[]> {
  const res = await api.get(`/conversations/${userId}/messages`);
  return Array.isArray(res.data) ? res.data : (res.data.messages ?? []);
}
