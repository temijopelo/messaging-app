// src/crypto/keyManager.ts

const DB_NAME = "whisperbox-keys";
const DB_VERSION = 2;
const STORE_NAME = "keys";

export interface WrappedKeyData {
  wrappedPrivateKey: string;
  pbkdf2Salt: string;
}

interface SessionPrivateKeyData {
  jwk: JsonWebKey;
}

// ─── IndexedDB helpers ────────────────────────────────────────────────────────

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME))
        db.createObjectStore(STORE_NAME);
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

// ─── Base64 helpers ───────────────────────────────────────────────────────────

function toBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = buffer instanceof Uint8Array ? buffer : new Uint8Array(buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++)
    binary += String.fromCharCode(bytes[i]);
  return btoa(binary);
}

function fromBase64(base64: string): ArrayBuffer {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes.buffer;
}

function sessionPrivateKeyStorageKey(userId: string): string {
  return `session-private-key-${userId}`;
}

// ─── Key derivation ───────────────────────────────────────────────────────────

// Derives AES-GCM-256 key from password+salt via PBKDF2.
// We use AES-GCM (not AES-KW) because AES-KW requires plaintext to be a
// multiple of 8 bytes, and RSA-2048 PKCS8 = 1218 bytes (1218 % 8 = 2 → fails).
// The server stores the blob verbatim so the internal format doesn't matter.
async function deriveKeyFromPassword(
  password: string,
  salt: BufferSource,
  usages: KeyUsage[],
): Promise<CryptoKey> {
  const passwordKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"],
  );
  return crypto.subtle.deriveKey(
    { name: "PBKDF2", salt, iterations: 100_000, hash: "SHA-256" },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    usages,
  );
}

// ─── RSA key pair ─────────────────────────────────────────────────────────────

export async function generateKeyPair(): Promise<{
  publicKey: CryptoKey;
  privateKey: CryptoKey;
}> {
  return crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"],
  );
}

export async function exportPublicKey(publicKey: CryptoKey): Promise<string> {
  const exported = await crypto.subtle.exportKey("spki", publicKey);
  return toBase64(exported);
}

export async function importPublicKey(base64: string): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "spki",
    fromBase64(base64),
    { name: "RSA-OAEP", hash: "SHA-256" },
    false,
    ["encrypt"],
  );
}

export async function exportPrivateKey(
  privateKey: CryptoKey,
): Promise<JsonWebKey> {
  return crypto.subtle.exportKey("jwk", privateKey);
}

export async function importPrivateKey(jwk: JsonWebKey): Promise<CryptoKey> {
  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["decrypt"],
  );
}

// ─── Private key wrapping ─────────────────────────────────────────────────────

// Strategy: export private key as JWK (JSON string), encrypt with AES-GCM.
// We prepend the 12-byte IV to the ciphertext and base64 the whole thing.
// The server stores this blob verbatim — it never inspects the format.
export async function wrapPrivateKeyWithPassword(
  privateKey: CryptoKey,
  password: string,
): Promise<WrappedKeyData> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const iv = crypto.getRandomValues(new Uint8Array(12));

  const encKey = await deriveKeyFromPassword(password, salt, ["encrypt"]);

  // Export as JWK then encode to bytes
  const jwk = await crypto.subtle.exportKey("jwk", privateKey);
  const jwkBytes = new TextEncoder().encode(JSON.stringify(jwk));

  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    encKey,
    jwkBytes,
  );

  // Combine: [12 bytes IV][ciphertext]
  const blob = new Uint8Array(12 + ciphertext.byteLength);
  blob.set(iv, 0);
  blob.set(new Uint8Array(ciphertext), 12);

  return {
    wrappedPrivateKey: toBase64(blob),
    pbkdf2Salt: toBase64(salt),
  };
}

export async function unwrapPrivateKeyWithPassword(
  wrappedBase64: string,
  saltBase64: string,
  password: string,
): Promise<CryptoKey> {
  const blob = new Uint8Array(fromBase64(wrappedBase64));
  const salt = fromBase64(saltBase64);

  const iv = blob.slice(0, 12);
  const ciphertext = blob.slice(12);

  const decKey = await deriveKeyFromPassword(password, salt, ["decrypt"]);

  const jwkBytes = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    decKey,
    ciphertext,
  );

  const jwk = JSON.parse(new TextDecoder().decode(jwkBytes));

  return crypto.subtle.importKey(
    "jwk",
    jwk,
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["decrypt"],
  );
}

// ─── IndexedDB persistence ────────────────────────────────────────────────────

export async function storeWrappedPrivateKey(
  userId: string,
  wrappedPrivateKey: string,
  pbkdf2Salt: string,
): Promise<void> {
  await idbSet(`wrapped-private-${userId}`, { wrappedPrivateKey, pbkdf2Salt });
}

export async function getWrappedPrivateKey(
  userId: string,
): Promise<{ wrappedPrivateKey: string; pbkdf2Salt: string } | null> {
  return (await idbGet(`wrapped-private-${userId}`)) ?? null;
}

export async function storePublicKey(
  userId: string,
  pub: string,
): Promise<void> {
  await idbSet(`public-${userId}`, pub);
}

export async function hasStoredKeys(userId: string): Promise<boolean> {
  return !!(await getWrappedPrivateKey(userId));
}

export async function deleteUserKeys(userId: string): Promise<void> {
  await idbDelete(`wrapped-private-${userId}`);
  await idbDelete(`public-${userId}`);
  sessionPrivateKeyCache.delete(userId);
}

export async function clearAllKeys(): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  sessionPrivateKeyCache.clear();
}

// ─── Session cache (cleared on page reload) ───────────────────────────────────

const sessionPrivateKeyCache = new Map<string, CryptoKey>();

export function cacheSessionPrivateKey(userId: string, key: CryptoKey): void {
  sessionPrivateKeyCache.set(userId, key);
}

export function getCachedPrivateKey(userId: string): CryptoKey | undefined {
  return sessionPrivateKeyCache.get(userId);
}

export async function getPrivateKey(
  userId: string,
): Promise<CryptoKey | undefined> {
  return getCachedPrivateKey(userId);
}

// ─── High-level helpers ───────────────────────────────────────────────────────

// Call once at registration or when generating a new device key pair.
// Returns the three values the server needs, and populates local storage + cache.
export async function setupUserKeysWithPassword(
  userId: string,
  password: string,
): Promise<{
  publicKeyBase64: string;
  wrappedPrivateKey: string;
  pbkdf2Salt: string;
}> {
  const { publicKey, privateKey } = await generateKeyPair();
  const publicKeyBase64 = await exportPublicKey(publicKey);
  const { wrappedPrivateKey, pbkdf2Salt } = await wrapPrivateKeyWithPassword(
    privateKey,
    password,
  );

  await storeWrappedPrivateKey(userId, wrappedPrivateKey, pbkdf2Salt);
  cacheSessionPrivateKey(userId, privateKey); // live key ready for this session
  return { publicKeyBase64, wrappedPrivateKey, pbkdf2Salt };
}

// Retrieve the private key for this session (from cache or unwrap from storage).
export async function loadPrivateKeyForSession(
  userId: string,
  password: string,
): Promise<CryptoKey | null> {
  const cached = getCachedPrivateKey(userId);
  if (cached) return cached;

  const stored = await getWrappedPrivateKey(userId);
  if (!stored) return null;

  try {
    const key = await unwrapPrivateKeyWithPassword(
      stored.wrappedPrivateKey,
      stored.pbkdf2Salt,
      password,
    );
    cacheSessionPrivateKey(userId, key);
    return key;
  } catch {
    return null;
  }
}

export async function storeSessionPrivateKey(
  userId: string,
  privateKey: CryptoKey,
): Promise<void> {
  const jwk = await exportPrivateKey(privateKey);
  sessionStorage.setItem(
    sessionPrivateKeyStorageKey(userId),
    JSON.stringify({ jwk }),
  );
}

export async function loadSessionPrivateKey(
  userId: string,
): Promise<CryptoKey | null> {
  const stored = sessionStorage.getItem(sessionPrivateKeyStorageKey(userId));
  if (!stored) return null;

  try {
    const parsed = JSON.parse(stored) as SessionPrivateKeyData;
    const key = await importPrivateKey(parsed.jwk);
    cacheSessionPrivateKey(userId, key);
    return key;
  } catch {
    return null;
  }
}

export function clearSessionPrivateKey(userId: string): void {
  sessionStorage.removeItem(sessionPrivateKeyStorageKey(userId));
}
