// src/crypto/messageEncryption.ts

export interface EncryptedPayload {
  ciphertext: string; // base64 AES-GCM ciphertext
  encryptedKey: string; // base64 RSA-OAEP wrapped AES key for recipient
  encryptedKeyForSelf: string; // base64 RSA-OAEP wrapped AES key for sender
  iv: string; // base64 96-bit IV
}

function toBase64(input: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : new Uint8Array(
          (input as ArrayBufferView).buffer,
          (input as ArrayBufferView).byteOffset,
          (input as ArrayBufferView).byteLength,
        );
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(base64: string): ArrayBuffer {
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0)).buffer;
}

/**
 * Encrypt `plaintext` for a recipient, also wrapping the key for the sender
 * so sent messages can be read back in conversation history.
 */
export async function encryptMessage(
  plaintext: string,
  recipientPublicKey: CryptoKey,
  senderPublicKey: CryptoKey,
): Promise<EncryptedPayload> {
  // 1. Ephemeral AES-256-GCM key
  const aesKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );

  // 2. Random 12-byte IV
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 3. Encrypt plaintext
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    new TextEncoder().encode(plaintext),
  );

  // 4. Export raw AES key to wrap for both parties
  const rawAesKey = await crypto.subtle.exportKey("raw", aesKey);

  // 5. Wrap for recipient AND sender simultaneously
  const [encryptedKey, encryptedKeyForSelf] = await Promise.all([
    crypto.subtle.encrypt({ name: "RSA-OAEP" }, recipientPublicKey, rawAesKey),
    crypto.subtle.encrypt({ name: "RSA-OAEP" }, senderPublicKey, rawAesKey),
  ]);

  return {
    ciphertext: toBase64(ciphertext),
    encryptedKey: toBase64(encryptedKey),
    encryptedKeyForSelf: toBase64(encryptedKeyForSelf),
    iv: toBase64(iv),
  };
}

/**
 * Decrypt a message.
 * Pass `isSender = true` to use encryptedKeyForSelf (for own sent messages).
 */
export async function decryptMessage(
  payload: EncryptedPayload,
  privateKey: CryptoKey,
  isSender: boolean,
): Promise<string> {
  const wrappedKey = isSender
    ? payload.encryptedKeyForSelf
    : payload.encryptedKey;

  if (!wrappedKey) throw new Error("No wrapped key available for this role");

  // 1. Unwrap AES key
  const rawAesKey = await crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    fromBase64(wrappedKey),
  );

  // 2. Import AES key
  const aesKey = await crypto.subtle.importKey(
    "raw",
    rawAesKey,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );

  // 3. Decrypt
  const plaintext = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64(payload.iv) },
    aesKey,
    fromBase64(payload.ciphertext),
  );

  return new TextDecoder().decode(plaintext);
}
