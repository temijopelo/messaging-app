// src/crypto/messageEncryption.ts

export interface EncryptedPayload {
  ciphertext: string; // base64 AES-GCM encrypted message
  encryptedKey: string; // base64 RSA-OAEP wrapped AES key
  iv: string; // base64 initialization vector
}

function toBase64(input: ArrayBuffer | ArrayBufferView): string {
  const bytes =
    input instanceof ArrayBuffer
      ? new Uint8Array(input)
      : new Uint8Array(
          input.buffer,
          (input as ArrayBufferView).byteOffset,
          (input as ArrayBufferView).byteLength,
        );
  return btoa(String.fromCharCode(...bytes));
}

function fromBase64(base64: string): ArrayBuffer {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  return bytes.buffer;
}

// Encrypt a plaintext message for a recipient
export async function encryptMessage(
  plaintext: string,
  recipientPublicKey: CryptoKey,
): Promise<EncryptedPayload> {
  // 1. Generate a one-time AES-GCM symmetric key
  const aesKey = await crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"],
  );

  // 2. Generate a random IV (12 bytes for AES-GCM)
  const iv = crypto.getRandomValues(new Uint8Array(12));

  // 3. Encrypt the message with AES-GCM
  const encodedMessage = new TextEncoder().encode(plaintext);
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    encodedMessage,
  );

  // 4. Wrap (encrypt) the AES key with the recipient's RSA public key
  const rawAesKey = await crypto.subtle.exportKey("raw", aesKey);
  const encryptedKey = await crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    recipientPublicKey,
    rawAesKey,
  );

  return {
    ciphertext: toBase64(ciphertext),
    encryptedKey: toBase64(encryptedKey),
    iv: toBase64(iv),
  };
}

// Decrypt a message using the recipient's private key
export async function decryptMessage(
  payload: EncryptedPayload,
  privateKey: CryptoKey,
): Promise<string> {
  // 1. Unwrap the AES key using the RSA private key
  const encryptedKeyBytes = fromBase64(payload.encryptedKey);
  const rawAesKey = await crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    encryptedKeyBytes,
  );

  // 2. Import the raw AES key
  const aesKey = await crypto.subtle.importKey(
    "raw",
    rawAesKey,
    { name: "AES-GCM" },
    false,
    ["decrypt"],
  );

  // 3. Decrypt the ciphertext
  const iv = fromBase64(payload.iv);
  const ciphertextBytes = fromBase64(payload.ciphertext);
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    aesKey,
    ciphertextBytes,
  );

  return new TextDecoder().decode(decrypted);
}
