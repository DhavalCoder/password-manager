# Security Policy & Threat Model

## Reporting a Vulnerability

If you discover a security vulnerability within VaultGuru, please do not disclose it publicly. 
Instead, report it immediately to the internal IT / Security team via the in-app "Support & Feedback" form in Settings, or directly email the system administrator.

## Threat Model

### What we protect against:
1. **Database Breaches:** If the Supabase database is completely dumped or compromised by a malicious actor, they will only obtain encrypted ciphertexts (AES-256-GCM) and encrypted vault keys. Without the users' master passwords, the data is mathematically unreadable.
2. **Malicious Server Admin:** A rogue sysadmin cannot read user passwords. The RSA private keys used for sharing are wrapped in the user's AES vault keys.
3. **Network Interception (MitM):** TLS protects data in transit, but even if TLS is stripped, the payloads are already encrypted by the client before transmission.
4. **Brute Force (Offline):** The Master Password is run through PBKDF2 with a randomized salt and 600,000+ iterations, drastically slowing down offline brute-force attacks if the database is leaked.

### What we DO NOT protect against:
1. **Client-Side Malware / Keyloggers:** If a user's local operating system or browser is compromised with a keylogger or memory-scraping malware, the plaintext Master Password and decrypted memory state can be stolen.
2. **Weak Master Passwords:** If a user chooses a weak, easily guessable Master Password (e.g., "password123"), an attacker with a database dump could trivially brute-force the KEK. (Use a strong passphrase!)
3. **Phishing:** If a user is tricked into entering their Master Password on a fake clone of the VaultGuru website, the attacker will capture it.
4. **Lost Master Password:** Because the system is true Zero-Knowledge, there is **no "Forgot Password" backdoor**. If a user loses their Master Password and Recovery Key, their vault data is permanently irrecoverable.

## Cryptographic Primitives
- **Symmetric Encryption:** `AES-GCM` (256-bit) with 12-byte random IVs.
- **Key Derivation:** `PBKDF2` (SHA-256, 600,000 iterations, random 16-byte salt).
- **Asymmetric Encryption (Sharing):** `RSA-OAEP` (2048-bit).
- **Text Encoding:** UTF-8 via `TextEncoder` and standard Base64 conversion.
