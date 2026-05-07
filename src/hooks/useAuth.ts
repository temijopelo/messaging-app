// src/hooks/useAuth.ts
import { useState, useCallback, useEffect } from "react";
import * as API from "../api/whisperbox";
import {
  setupUserKeysWithPassword,
  loadPrivateKeyForSession,
  loadSessionPrivateKey,
  hasStoredKeys,
  clearAllKeys,
  clearSessionPrivateKey,
  storePublicKey,
  storeWrappedPrivateKey,
  storeSessionPrivateKey,
} from "../crypto/keyManager";
import type { User } from "../types";

interface UseAuthReturn {
  user: User | null;
  loading: boolean;
  error: string;
  status: string;
  privateKey: CryptoKey | null;
  login: (username: string, password: string) => Promise<boolean>;
  register: (
    username: string,
    displayName: string,
    password: string,
  ) => Promise<boolean>;
  logout: () => void;
  clearError: () => void;
}

function saveSession(user: User): void {
  localStorage.setItem("wb_user", JSON.stringify(user));
  localStorage.setItem("token", user.token);
  sessionStorage.setItem("wb_user", JSON.stringify(user));
  sessionStorage.setItem("token", user.token);
}

function saveRefreshToken(refreshToken: string): void {
  localStorage.setItem("refresh_token", refreshToken);
}

function loadSavedUser(): User | null {
  const stored =
    localStorage.getItem("wb_user") ?? sessionStorage.getItem("wb_user");
  return stored ? (JSON.parse(stored) as User) : null;
}

function parseApiError(e: any): string {
  const d = e?.response?.data;
  if (!d) return e?.message ?? "Unknown error";
  if (typeof d === "string") return d;
  if (Array.isArray(d.detail))
    return d.detail
      .map((x: any) => `${x.loc?.slice(-1)[0]}: ${x.msg}`)
      .join("; ");
  return d.detail ?? d.error ?? d.message ?? JSON.stringify(d);
}

export function useAuth(): UseAuthReturn {
  const [user, setUser] = useState<User | null>(() => loadSavedUser());
  const [privateKey, setPrivateKey] = useState<CryptoKey | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  // ── Register ──────────────────────────────────────────────────────────────
  const register = useCallback(
    async (
      username: string,
      displayName: string,
      password: string,
    ): Promise<boolean> => {
      setLoading(true);
      setError("");
      setStatus("Generating encryption keys…");
      try {
        // Step 1: generate ONE key pair with a temp ID
        // We don't know the real UUID yet — that comes from the server
        const tempId = `temp-${username}`;
        const { publicKeyBase64, wrappedPrivateKey, pbkdf2Salt } =
          await setupUserKeysWithPassword(tempId, password);

        setStatus("Registering account…");

        // Step 2: register — send public key + wrapped private key to server
        const data = await API.register(
          username,
          displayName,
          password,
          publicKeyBase64,
          wrappedPrivateKey,
          pbkdf2Salt,
        );

        // Step 3: migrate local storage from tempId → real server UUID
        // DO NOT generate new keys — reuse the exact same key material
        const userId: string = data.user.id;
        const token: string = data.access_token;
        saveRefreshToken(data.refresh_token);

        await storeWrappedPrivateKey(userId, wrappedPrivateKey, pbkdf2Salt);
        await storePublicKey(userId, publicKeyBase64);

        // The private key is already cached under tempId in session memory;
        // cache it again under the real userId
        const pk = await loadPrivateKeyForSession(userId, password);
        if (pk) {
          setPrivateKey(pk);
          await storeSessionPrivateKey(userId, pk);
        }

        const newUser: User = {
          userId,
          username: data.user.username,
          displayName: data.user.display_name,
          token,
        };
        saveSession(newUser);
        setUser(newUser);
        setStatus("");
        return true;
      } catch (e: any) {
        setError(parseApiError(e));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // ── Login ─────────────────────────────────────────────────────────────────
  const login = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      setLoading(true);
      setError("");
      setStatus("Authenticating…");
      try {
        const data = await API.login(username, password);
        const userId: string = data.user.id;
        const token: string = data.access_token;
        saveRefreshToken(data.refresh_token);

        setStatus("Loading encryption keys…");

        let pk: CryptoKey | null = null;

        if (await hasStoredKeys(userId)) {
          // This device already has the wrapped key — just unwrap it
          pk = await loadPrivateKeyForSession(userId, password);
          if (!pk) {
            setError("Could not decrypt local keys — check your password.");
            return false;
          }
        } else if (data.user.wrapped_private_key && data.user.pbkdf2_salt) {
          // New device: server returned the wrapped key — store & unwrap locally
          setStatus("Restoring keys from server…");
          await storeWrappedPrivateKey(
            userId,
            data.user.wrapped_private_key,
            data.user.pbkdf2_salt,
          );
          await storePublicKey(userId, data.user.public_key);
          pk = await loadPrivateKeyForSession(userId, password);
          if (!pk) {
            setError(
              "Could not decrypt server-stored keys — check your password.",
            );
            return false;
          }
        } else {
          // Fallback: generate a fresh key pair and update the server
          setStatus("Generating new key pair for this device…");
          const { publicKeyBase64, wrappedPrivateKey, pbkdf2Salt } =
            await setupUserKeysWithPassword(userId, password);
          await API.updatePublicKey(
            publicKeyBase64,
            wrappedPrivateKey,
            pbkdf2Salt,
          );
          await storePublicKey(userId, publicKeyBase64);
          pk = await loadPrivateKeyForSession(userId, password);
        }

        if (pk) {
          setPrivateKey(pk);
          await storeSessionPrivateKey(userId, pk);
        }

        const loggedIn: User = {
          userId,
          username: data.user.username,
          displayName: data.user.display_name,
          token,
        };
        saveSession(loggedIn);
        setUser(loggedIn);
        setStatus("");
        return true;
      } catch (e: any) {
        setError(parseApiError(e));
        return false;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // ── Logout ────────────────────────────────────────────────────────────────
  const logout = useCallback(() => {
    if (user?.userId) clearSessionPrivateKey(user.userId);
    clearAllKeys();
    sessionStorage.clear();
    localStorage.removeItem("wb_user");
    localStorage.removeItem("token");
    localStorage.removeItem("refresh_token");
    setUser(null);
    setPrivateKey(null);
    setError("");
    setStatus("");
  }, [user?.userId]);

  // Restore a fresh access token if the app reloads and we still have a refresh token.
  useEffect(() => {
    const currentUser = loadSavedUser();
    const refreshToken = localStorage.getItem("refresh_token");

    if (!currentUser || !refreshToken) return;

    void (async () => {
      try {
        const existingKey = await loadSessionPrivateKey(currentUser.userId);
        if (existingKey) {
          setPrivateKey(existingKey);
        }

        const refreshed = await API.refreshAccessToken(refreshToken);
        const renewedUser: User = {
          ...currentUser,
          token: refreshed.access_token,
        };
        saveSession(renewedUser);
        saveRefreshToken(refreshed.refresh_token);
        setUser(renewedUser);
      } catch {
        // Keep the existing session if refresh fails; user can log in again.
      }
    })();
  }, []);

  const clearError = useCallback(() => setError(""), []);

  return {
    user,
    loading,
    error,
    status,
    privateKey,
    login,
    register,
    logout,
    clearError,
  };
}
