// src/crypto/keyManager.ts

const DB_NAME = "whisperbox-keys";
const DB_VERSION = 2; // Incremented version for new schema
const STORE_NAME = "keys";
const SESSION_STORE_NAME = "sessions";

// Types
export interface WrappedKeyData {
  wrappedPrivateKey: string;
  pbkdf2Salt: string;
}

export interface UserKeyMetadata {
  userId: string;
  publicKeyBase64: string;
  wrappedPrivateKey?: string;
  pbkdf2Salt?: string;
  createdAt: number;
}

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = (event) => {
      const db = req.result;
      // Create keys store if it doesn't exist
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME);
      }
      // Create sessions store for temporary session keys
      if (!db.objectStoreNames.contains(SESSION_STORE_NAME)) {
        db.createObjectStore(SESSION_STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbSet(key: string, value: any): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(value, key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbGet(key: string): Promise<any | undefined> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readonly");
    const req = tx.objectStore(STORE_NAME).get(key);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function idbDelete(key: string): Promise<void> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(key);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

// Helper: ArrayBuffer to Base64
function toBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof ArrayBuffer ? new Uint8Array(buffer) : buffer;
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

// Helper: Base64 to Uint8Array
function fromBase64(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

// Generate RSA-OAEP key pair for a user
export async function generateKeyPair(): Promise<{
  publicKey: CryptoKey;
  privateKey: CryptoKey;
}> {
  const keyPair = await crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true, // extractable (needed for wrapping/exporting)
    ["encrypt", "decrypt"],
  );
  return keyPair;
}

// Export public key as base64 to send to backend
export async function exportPublicKey(publicKey: CryptoKey): Promise<string> {
  const exported = await crypto.subtle.exportKey("spki", publicKey);
  return toBase64(exported);
}

// Import a recipient's public key from base64 (fetched from backend)
export async function importPublicKey(base64: string): Promise<CryptoKey> {
  const binary = fromBase64(base64);
  return crypto.subtle.importKey(
    "spki",
    binary,
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
}

// Wrap private key with password using PBKDF2 and AES-KW
export async function wrapPrivateKeyWithPassword(
  privateKey: CryptoKey,
  password: string,
): Promise<WrappedKeyData> {
  // Generate random salt (128 bits = 16 bytes)
  const salt = crypto.getRandomValues(new Uint8Array(16));

  // Import password as key material
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );

  // Derive a key using PBKDF2
  const derivedKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    passwordKey,
    { name: "AES-KW", length: 256 },
    false,
    ["wrapKey", "unwrapKey"],
  );

  // Wrap the private key with AES-KW
  const wrappedKey = await crypto.subtle.wrapKey(
    "jwk",
    privateKey,
    derivedKey,
    "AES-KW",
  );

  return {
    wrappedPrivateKey: toBase64(wrappedKey),
    pbkdf2Salt: toBase64(salt),
  };
}

// Unwrap private key using password
export async function unwrapPrivateKeyWithPassword(
  wrappedPrivateKeyBase64: string,
  pbkdf2SaltBase64: string,
  password: string,
): Promise<CryptoKey> {
  const wrappedKey = fromBase64(wrappedPrivateKeyBase64);
  const salt = fromBase64(pbkdf2SaltBase64);

  // Import password as key material
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );

  // Derive key from password
  const derivedKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    passwordKey,
    { name: "AES-KW", length: 256 },
    false,
    ["unwrapKey"],
  );

  // Unwrap the private key
  return await crypto.subtle.unwrapKey(
    "jwk",
    wrappedKey,
    derivedKey,
    "AES-KW",
    {
      name: "RSA-OAEP",
      hash: "SHA-256",
    },
    true, // extractable - needed for decryption
    ["decrypt"],
  );
}

// Store private key in IndexedDB (direct storage for session)
export async function storePrivateKey(
  userId: string,
  privateKey: CryptoKey,
): Promise<void> {
  // Store the raw CryptoKey object (only works in secure contexts)
  // Note: CryptoKey objects cannot be stored directly in IndexedDB across sessions
  // We'll store the wrapped version instead
  throw new Error("Use storeWrappedPrivateKey instead for persistence");
}

// Store wrapped private key (for persistence across sessions)
export async function storeWrappedPrivateKey(
  userId: string,
  wrappedPrivateKey: string,
  pbkdf2Salt: string,
): Promise<void> {
  await idbSet(`wrapped-private-${userId}`, {
    wrappedPrivateKey,
    pbkdf2Salt,
    timestamp: Date.now(),
  });
}

// Get wrapped private key from storage
export async function getWrappedPrivateKey(
  userId: string,
): Promise<{ wrappedPrivateKey: string; pbkdf2Salt: string } | null> {
  const data = await idbGet(`wrapped-private-${userId}`);
  return data || null;
}

// Retrieve and unwrap private key from storage
export async function getAndUnwrapPrivateKey(
  userId: string,
  password: string,
): Promise<CryptoKey | null> {
  const wrappedData = await getWrappedPrivateKey(userId);
  if (!wrappedData) return null;

  try {
    return await unwrapPrivateKeyWithPassword(
      wrappedData.wrappedPrivateKey,
      wrappedData.pbkdf2Salt,
      password,
    );
  } catch (error) {
    console.error("Failed to unwrap private key:", error);
    return null;
  }
}

// Store session private key (in-memory cache, cleared on page reload)
let sessionPrivateKeyCache: Map<string, CryptoKey> = new Map();

export function cacheSessionPrivateKey(
  userId: string,
  privateKey: CryptoKey,
): void {
  sessionPrivateKeyCache.set(userId, privateKey);
}

export function getCachedPrivateKey(userId: string): CryptoKey | undefined {
  return sessionPrivateKeyCache.get(userId);
}

export async function getPrivateKey(
  userId: string,
): Promise<CryptoKey | undefined> {
  return getCachedPrivateKey(userId);
}

export function clearSessionCache(): void {
  sessionPrivateKeyCache.clear();
}

// Generate and store key pair, return public key and wrapped data for registration
export async function setupUserKeysWithPassword(
  userId: string,
  password: string,
): Promise<{
  publicKeyBase64: string;
  wrappedPrivateKey: string;
  pbkdf2Salt: string;
}> {
  // Generate key pair
  const { publicKey, privateKey } = await generateKeyPair();

  // Export public key
  const publicKeyBase64 = await exportPublicKey(publicKey);

  // Wrap private key with password
  const { wrappedPrivateKey, pbkdf2Salt } = await wrapPrivateKeyWithPassword(
    privateKey,
    password,
  );

  // Store wrapped private key locally for future sessions
  await storeWrappedPrivateKey(userId, wrappedPrivateKey, pbkdf2Salt);

  // Cache the unwrapped private key for current session
  const unwrappedPrivateKey = await unwrapPrivateKeyWithPassword(
    wrappedPrivateKey,
    pbkdf2Salt,
    password,
  );
  cacheSessionPrivateKey(userId, unwrappedPrivateKey);

  return {
    publicKeyBase64,
    wrappedPrivateKey,
    pbkdf2Salt,
  };
}

// Load private key for current session (from wrapped storage)
export async function loadPrivateKeyForSession(
  userId: string,
  password: string,
): Promise<CryptoKey | null> {
  // Check cache first
  const cached = getCachedPrivateKey(userId);
  if (cached) return cached;

  // Try to get from storage and unwrap
  const privateKey = await getAndUnwrapPrivateKey(userId, password);
  if (privateKey) {
    cacheSessionPrivateKey(userId, privateKey);
  }

  return privateKey;
}

// Delete user's keys from storage
export async function deleteUserKeys(userId: string): Promise<void> {
  await idbDelete(`wrapped-private-${userId}`);
  sessionPrivateKeyCache.delete(userId);
}

// Check if user has keys stored
export async function hasStoredKeys(userId: string): Promise<boolean> {
  const wrapped = await getWrappedPrivateKey(userId);
  return wrapped !== null;
}

// Export public key from stored keys (if needed for rotation)
export async function getStoredPublicKey(
  userId: string,
): Promise<string | null> {
  // You might want to store public key separately
  const publicKeyData = await idbGet(`public-${userId}`);
  return publicKeyData || null;
}

// Store public key separately for quick access
export async function storePublicKey(
  userId: string,
  publicKeyBase64: string,
): Promise<void> {
  await idbSet(`public-${userId}`, publicKeyBase64);
}

// Derive a key from password for local encryption (not for server)
export async function deriveLocalKey(
  password: string,
  salt: Uint8Array,
): Promise<CryptoKey> {
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );

  return await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt,
      iterations: 100000,
      hash: "SHA-256",
    },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"],
  );
}

// Clear all stored keys (logout)
export async function clearAllKeys(): Promise<void> {
  const db = await openDB();
  const tx = db.transaction(STORE_NAME, "readwrite");
  const store = tx.objectStore(STORE_NAME);
  store.clear();
  await new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  sessionPrivateKeyCache.clear();
}
