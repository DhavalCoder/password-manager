// lib/crypto.ts
// VaultGuru Zero-Knowledge Crypto Module

const PBKDF2_ITERATIONS = 600000;
const SALT_SIZE = 16;
const IV_SIZE = 12;

// --- UTILS ---
export function bufferToBase64(buffer: ArrayBuffer | Uint8Array): string {
  const bytes = new Uint8Array(buffer);
  let binary = '';
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function base64ToBuffer(base64: string): any {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

// --- V2 KEY HIERARCHY ---

/** Generates a random salt for PBKDF2 */
export function generateSalt(): string {
  const salt = window.crypto.getRandomValues(new Uint8Array(SALT_SIZE));
  return bufferToBase64(salt);
}

/** Derives the Key Encryption Key (KEK) from the Master Password */
export async function deriveKeyEncryptionKey(password: string, saltBase64: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const passwordKey = await window.crypto.subtle.importKey(
    "raw",
    encoder.encode(password),
    { name: "PBKDF2" },
    false,
    ["deriveKey"]
  );

  return window.crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: base64ToBuffer(saltBase64),
      iterations: PBKDF2_ITERATIONS,
      hash: "SHA-256"
    },
    passwordKey,
    { name: "AES-GCM", length: 256 },
    false,
    ["encrypt", "decrypt"]
  );
}

/** Generates a random 256-bit Vault Key */
export async function generateVaultKey(): Promise<CryptoKey> {
  return window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt", "decrypt"]
  );
}

/** Wraps (encrypts) the Vault Key using the KEK */
export async function wrapVaultKey(vaultKey: CryptoKey, kek: CryptoKey): Promise<string> {
  const exportedVaultKey = await window.crypto.subtle.exportKey("raw", vaultKey);
  const iv = window.crypto.getRandomValues(new Uint8Array(IV_SIZE));
  
  const ciphertext = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    kek,
    exportedVaultKey
  );

  const payload = new Uint8Array(iv.byteLength + ciphertext.byteLength);
  payload.set(iv, 0);
  payload.set(new Uint8Array(ciphertext), iv.byteLength);
  
  return bufferToBase64(payload);
}

/** Unwraps (decrypts) the Vault Key using the KEK. Throws if wrong password. */
export async function unwrapVaultKey(wrappedBase64: string, kek: CryptoKey): Promise<CryptoKey> {
  const payload = base64ToBuffer(wrappedBase64);
  const iv = payload.slice(0, IV_SIZE);
  const ciphertext = payload.slice(IV_SIZE);

  const rawVaultKey = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    kek,
    ciphertext
  );

  return window.crypto.subtle.importKey(
    "raw",
    rawVaultKey,
    "AES-GCM",
    true,
    ["encrypt", "decrypt"]
  );
}


// --- V2 DATA ENCRYPTION ---

/** Encrypts data using the Vault Key. Adds a v2: prefix. */
export async function encryptItemData(text: string, vaultKey: CryptoKey): Promise<string> {
  if (!text) return text;
  const iv = window.crypto.getRandomValues(new Uint8Array(IV_SIZE));
  const encoded = new TextEncoder().encode(text);

  const ciphertext = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    vaultKey,
    encoded
  );

  const payload = new Uint8Array(iv.byteLength + ciphertext.byteLength);
  payload.set(iv, 0);
  payload.set(new Uint8Array(ciphertext), iv.byteLength);

  return "v2:" + bufferToBase64(payload);
}

/** Decrypts V2 data using Vault Key. Throws if wrong key. */
export async function decryptItemDataV2(encryptedBase64: string, vaultKey: CryptoKey): Promise<string> {
  if (!encryptedBase64) return encryptedBase64;
  const rawBase64 = encryptedBase64.startsWith('v2:') ? encryptedBase64.substring(3) : encryptedBase64;
  const payload = base64ToBuffer(rawBase64);
  const iv = payload.slice(0, IV_SIZE);
  const ciphertext = payload.slice(IV_SIZE);

  const decrypted = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    vaultKey,
    ciphertext
  );

  return new TextDecoder().decode(decrypted);
}


// --- V1 LEGACY CRYPTO (Keep for Lazy Migration) ---

export async function getAesKeyV1(masterKey: string): Promise<CryptoKey> {
  const encoder = new TextEncoder();
  const keyData = encoder.encode(masterKey);
  const hash = await window.crypto.subtle.digest("SHA-256", keyData);
  return window.crypto.subtle.importKey(
    "raw",
    hash,
    "AES-GCM",
    false,
    ["encrypt", "decrypt"]
  );
}

export async function encryptDataV1(text: string, masterKey: string): Promise<string> {
  if (!text) return text;
  const key = await getAesKeyV1(masterKey);
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(text);

  const ciphertext = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    key,
    encoded
  );

  const payload = new Uint8Array(iv.byteLength + ciphertext.byteLength);
  payload.set(iv, 0);
  payload.set(new Uint8Array(ciphertext), iv.byteLength);
  return bufferToBase64(payload);
}

export async function decryptDataV1(encryptedBase64: string, masterKey: string): Promise<string> {
  if (!encryptedBase64) return encryptedBase64;
  try {
    const payload = base64ToBuffer(encryptedBase64);
    const iv = payload.slice(0, 12);
    const ciphertext = payload.slice(12);
    const key = await getAesKeyV1(masterKey);

    const decrypted = await window.crypto.subtle.decrypt(
      { name: "AES-GCM", iv },
      key,
      ciphertext
    );
    return new TextDecoder().decode(decrypted);
  } catch (err) {
    return "Decryption Failed - Wrong Key";
  }
}

/** 
 * Universal Decryptor: Checks version prefix. 
 * Requires BOTH vaultKey (for v2) and plain masterPassword (for v1 fallback) during the migration phase.
 */
export async function universalDecrypt(
  ciphertext: string, 
  vaultKey: CryptoKey | null, 
  masterPasswordV1: string | null
): Promise<{ plaintext: string, version: number }> {
  if (!ciphertext) return { plaintext: ciphertext, version: 1 };

  if (ciphertext.startsWith("v2:")) {
    if (!vaultKey) throw new Error("Vault Key missing for v2 decryption");
    const rawB64 = ciphertext.substring(3);
    return { plaintext: await decryptItemDataV2(rawB64, vaultKey), version: 2 };
  } else {
    // V1 fallback
    if (!masterPasswordV1) throw new Error("Master password missing for v1 fallback");
    return { plaintext: await decryptDataV1(ciphertext, masterPasswordV1), version: 1 };
  }
}

// --- PKI (RSA-OAEP) FOR SECURE SHARING ---

export async function generateRsaKeyPair(): Promise<CryptoKeyPair> {
  return window.crypto.subtle.generateKey(
    {
      name: "RSA-OAEP",
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: "SHA-256",
    },
    true,
    ["encrypt", "decrypt"]
  );
}

export async function exportPublicKey(key: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey("spki", key);
  return bufferToBase64(exported);
}

export async function exportPrivateKey(key: CryptoKey): Promise<string> {
  const exported = await window.crypto.subtle.exportKey("pkcs8", key);
  return bufferToBase64(exported);
}

export async function importPublicKey(spkiBase64: string): Promise<CryptoKey> {
  return window.crypto.subtle.importKey(
    "spki",
    base64ToBuffer(spkiBase64),
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["encrypt"]
  );
}

export async function importPrivateKey(pkcs8Base64: string): Promise<CryptoKey> {
  return window.crypto.subtle.importKey(
    "pkcs8",
    base64ToBuffer(pkcs8Base64),
    { name: "RSA-OAEP", hash: "SHA-256" },
    true,
    ["decrypt"]
  );
}

/** Wraps (encrypts) the RSA Private Key using the Vault Key */
export async function wrapPrivateKey(privateKey: CryptoKey, vaultKey: CryptoKey): Promise<string> {
  const exportedBase64 = await exportPrivateKey(privateKey);
  // Encrypt the base64 string using the Vault Key (same algorithm as items)
  return encryptItemData(exportedBase64, vaultKey);
}

/** Unwraps (decrypts) the RSA Private Key using the Vault Key */
export async function unwrapPrivateKey(wrapped: string, vaultKey: CryptoKey): Promise<CryptoKey> {
  let rawB64 = wrapped;
  if (wrapped.startsWith("v2:")) {
    rawB64 = await decryptItemDataV2(wrapped.substring(3), vaultKey);
  } else {
    throw new Error("Invalid wrapped private key format");
  }
  return importPrivateKey(rawB64);
}

/** Encrypts data (like an exported Item Key) using an RSA Public Key */
export async function encryptWithPublicKey(publicKey: CryptoKey, text: string): Promise<string> {
  const encoded = new TextEncoder().encode(text);
  const ciphertext = await window.crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    publicKey,
    encoded
  );
  return bufferToBase64(ciphertext);
}

/** Decrypts data using an RSA Private Key */
export async function decryptWithPrivateKey(privateKey: CryptoKey, encryptedBase64: string): Promise<string> {
  const ciphertext = base64ToBuffer(encryptedBase64);
  const decrypted = await window.crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    ciphertext
  );
  return new TextDecoder().decode(decrypted);
}

// --- HYBRID ENCRYPTION (for large payloads like RSA private keys) ---

/**
 * Hybrid encrypt: RSA-OAEP wraps a random AES-256 key, AES-GCM encrypts the data.
 * Use this when the plaintext exceeds RSA-OAEP's ~190 byte limit (e.g. org private keys).
 * Format: "hybrid:" + base64( [2-byte encKeyLen] [RSA-encrypted AES key] [12-byte IV] [AES-GCM ciphertext] )
 */
export async function hybridEncryptWithPublicKey(publicKey: CryptoKey, plaintext: string): Promise<string> {
  // 1. Generate random AES-256 key
  const aesKey = await window.crypto.subtle.generateKey(
    { name: "AES-GCM", length: 256 },
    true,
    ["encrypt"]
  );

  // 2. Encrypt plaintext with AES-GCM
  const iv = window.crypto.getRandomValues(new Uint8Array(12));
  const encoded = new TextEncoder().encode(plaintext);
  const aesCiphertext = await window.crypto.subtle.encrypt(
    { name: "AES-GCM", iv },
    aesKey,
    encoded
  );

  // 3. Export AES key (32 bytes) and encrypt with RSA-OAEP
  const rawAesKey = await window.crypto.subtle.exportKey("raw", aesKey);
  const encryptedAesKey = await window.crypto.subtle.encrypt(
    { name: "RSA-OAEP" },
    publicKey,
    rawAesKey
  );

  // 4. Pack: [2-byte length of encrypted AES key][encrypted AES key][IV][AES ciphertext]
  const encKeyLen = encryptedAesKey.byteLength;
  const result = new Uint8Array(2 + encKeyLen + 12 + aesCiphertext.byteLength);
  result[0] = (encKeyLen >> 8) & 0xFF;
  result[1] = encKeyLen & 0xFF;
  result.set(new Uint8Array(encryptedAesKey), 2);
  result.set(iv, 2 + encKeyLen);
  result.set(new Uint8Array(aesCiphertext), 2 + encKeyLen + 12);

  return "hybrid:" + bufferToBase64(result);
}

/**
 * Hybrid decrypt: Unwraps the AES key with RSA-OAEP, then decrypts data with AES-GCM.
 * Expects "hybrid:" prefix from hybridEncryptWithPublicKey.
 */
export async function hybridDecryptWithPrivateKey(privateKey: CryptoKey, encryptedBase64: string): Promise<string> {
  const raw = encryptedBase64.startsWith("hybrid:") ? encryptedBase64.substring(7) : encryptedBase64;
  const payload = base64ToBuffer(raw);

  // 1. Read encrypted AES key length
  const encKeyLen = (payload[0] << 8) | payload[1];

  // 2. Extract parts
  const encryptedAesKey = payload.slice(2, 2 + encKeyLen);
  const iv = payload.slice(2 + encKeyLen, 2 + encKeyLen + 12);
  const aesCiphertext = payload.slice(2 + encKeyLen + 12);

  // 3. Decrypt AES key with RSA-OAEP
  const rawAesKey = await window.crypto.subtle.decrypt(
    { name: "RSA-OAEP" },
    privateKey,
    encryptedAesKey
  );

  // 4. Import AES key and decrypt data
  const aesKey = await window.crypto.subtle.importKey(
    "raw",
    rawAesKey,
    { name: "AES-GCM" },
    false,
    ["decrypt"]
  );

  const decrypted = await window.crypto.subtle.decrypt(
    { name: "AES-GCM", iv },
    aesKey,
    aesCiphertext
  );

  return new TextDecoder().decode(decrypted);
}
