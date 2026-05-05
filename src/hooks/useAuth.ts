// src/hooks/useAuth.ts
//
// Encapsulates all authentication state and side-effects.
// Keeps App.tsx free of auth logic.

import { useState, useCallback } from "react";
import * as API from "../api/whisperbox";
import {
  setupUserKeysWithPassword,
  loadPrivateKeyForSession,
  hasStoredKeys,
  clearAllKeys,
  storePublicKey,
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
  clearStatus: () => void;
}

function saveSession(user: User): void {
  sessionStorage.setItem("wb_user", JSON.stringify(user));
  sessionStorage.setItem("wb_token", user.token);
  sessionStorage.setItem("wb_user_id", user.userId);
  sessionStorage.setItem("wb_username", user.username);
}

export function useAuth(): UseAuthReturn {
  const [user, setUser] = useState<User | null>(() => {
    const stored = sessionStorage.getItem("wb_user");
    return stored ? (JSON.parse(stored) as User) : null;
  });
  const [privateKey, setPrivateKey] = useState<CryptoKey | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [status, setStatus] = useState("");

  // ── Register ────────────────────────────────────────────────────────────

  const register = useCallback(
    async (
      username: string,
      displayName: string,
      password: string,
    ): Promise<boolean> => {
      setLoading(true);
      setError("");
      setStatus("Generating your encryption keys…");

      try {
        // Generate temporary user ID for key storage (will be replaced by server's UUID)
        const tempUserId = `temp-${username}`;

        // 1. Generate RSA key pair and wrap with password
        const { publicKeyBase64, wrappedPrivateKey, pbkdf2Salt } =
          await setupUserKeysWithPassword(tempUserId, password);

        setStatus("Registering account…");

        // 2. Register on server with public key, wrapped private key, and salt
        const data = await API.register(
          username,
          displayName,
          password,
          publicKeyBase64,
          wrappedPrivateKey,
          pbkdf2Salt,
        );

        // 3. Migrate keys from temp ID to actual user ID from server
        const actualUserId = data.user_id;

        // Re-store keys with actual user ID
        const { wrappedPrivateKey: finalWrappedKey, pbkdf2Salt: finalSalt } =
          await setupUserKeysWithPassword(actualUserId, password);

        // Update server with correct user ID
        await API.updatePublicKey(publicKeyBase64, finalWrappedKey, finalSalt);

        // Store public key for quick access
        await storePublicKey(actualUserId, publicKeyBase64);

        // Load private key for current session
        const loadedPrivateKey = await loadPrivateKeyForSession(
          actualUserId,
          password,
        );
        if (loadedPrivateKey) {
          setPrivateKey(loadedPrivateKey);
        }

        const newUser: User = {
          userId: actualUserId,
          username,
          displayName: displayName,
          token: data.token,
        };

        saveSession(newUser);
        setUser(newUser);
        setStatus("");
        return true;
      } catch (e: unknown) {
        const err = e as {
          response?: { data?: { error?: string } };
          message?: string;
        };
        setError(
          err.response?.data?.error ?? err.message ?? "Registration failed",
        );
        return false;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // ── Login ────────────────────────────────────────────────────────────────

  const login = useCallback(
    async (username: string, password: string): Promise<boolean> => {
      setLoading(true);
      setError("");
      setStatus("Authenticating…");

      try {
        // 1. Login to server
        const data = await API.login(username, password);
        const userId = data.user_id;

        setStatus("Loading encryption keys…");

        // 2. Check if we have wrapped keys stored locally
        const hasLocalKeys = await hasStoredKeys(userId);

        let privateKeyLoaded: CryptoKey | null = null;

        if (hasLocalKeys) {
          // Try to load and unwrap private key from local storage
          privateKeyLoaded = await loadPrivateKeyForSession(userId, password);

          if (!privateKeyLoaded) {
            // Password might be incorrect or keys corrupted
            setError("Failed to decrypt keys. Please check your password.");
            return false;
          }
        } else {
          // This is a new device - we need to request wrapped keys from server
          setStatus(
            "New device detected. Retrieving encrypted keys from server…",
          );

          // TODO: Fetch wrapped private key from server if API provides it
          // For now, we'll need to generate new keys and update server
          setStatus("Generating new key pair for this device…");

          const { publicKeyBase64, wrappedPrivateKey, pbkdf2Salt } =
            await setupUserKeysWithPassword(userId, password);

          // Update server with new wrapped keys for this device
          await API.updatePublicKey(
            publicKeyBase64,
            wrappedPrivateKey,
            pbkdf2Salt,
          );

          await storePublicKey(userId, publicKeyBase64);
          privateKeyLoaded = await loadPrivateKeyForSession(userId, password);
        }

        if (privateKeyLoaded) {
          setPrivateKey(privateKeyLoaded);
        }

        const loggedInUser: User = {
          userId: userId,
          username: data.username,
          displayName: data.display_name,
          token: data.token,
        };

        saveSession(loggedInUser);
        setUser(loggedInUser);
        setStatus("");
        return true;
      } catch (e: unknown) {
        const err = e as {
          response?: { data?: { error?: string } };
          message?: string;
        };
        setError(err.response?.data?.error ?? err.message ?? "Login failed");
        return false;
      } finally {
        setLoading(false);
      }
    },
    [],
  );

  // ── Logout ───────────────────────────────────────────────────────────────

  const logout = useCallback(() => {
    // Clear all stored keys from IndexedDB and cache
    clearAllKeys();
    // Clear session storage
    sessionStorage.clear();
    // Reset state
    setUser(null);
    setPrivateKey(null);
    setError("");
    setStatus("");
  }, []);

  // ── Clear Error and Status ───────────────────────────────────────────────

  const clearError = useCallback(() => setError(""), []);
  const clearStatus = useCallback(() => setStatus(""), []);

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
    clearStatus,
  };
}
