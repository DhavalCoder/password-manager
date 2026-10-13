# VaultGuru - Zero-Knowledge Password Manager

VaultGuru is a highly secure, zero-knowledge password manager designed for internal enterprise and team usage. It ensures that the server never sees your plaintext passwords, keys, or any sensitive data.

## Architecture
- **Frontend:** React 19 + TypeScript + Vite.
- **Backend:** Supabase (Postgres, Row Level Security, Edge Functions).
- **Encryption:** Client-side only using Web Crypto API (AES-GCM, PBKDF2).
- **Sharing:** Zero-knowledge cryptographic Peer-to-Peer sharing via RSA-OAEP Public Key Infrastructure.

## Core Security Tenets (Zero-Knowledge)
1. **Master Password is Never Sent:** The Master Password never leaves the browser.
2. **Master Vault Key:** A 256-bit AES-GCM vault key is generated upon signup. It is encrypted using a KEK (Key Encryption Key) derived via PBKDF2 from your Master Password, and stored securely on the server.
3. **Data Encryption:** All credentials, secure notes, and titles are encrypted locally in the browser before reaching Supabase.
4. **Zero-Knowledge Sharing:** When inviting team members or sharing items, keys are securely exchanged by wrapping them in the recipient's RSA Public Key. The server routes encrypted ciphertexts but cannot read them.

## Deployment & Setup

### 1. Database Migrations
Run the SQL migrations located in `supabase/migrations/` in your Supabase SQL Editor in numerical order (001 to 008) to set up the tables, Row Level Security policies, and trigger functions.

### 2. Environment Variables
Create a `.env` file in the `frontend/` directory with your Supabase credentials:
```
VITE_SUPABASE_URL=your_supabase_url
VITE_SUPABASE_ANON_KEY=your_supabase_anon_key
```

### 3. Edge Functions (AI Mapping)
To deploy the AI Smart Mapping function for CSV Imports via OpenRouter (using the Jev model):
1. Set up your OpenRouter keys in Supabase:
   `supabase secrets set OPENROUTER_API_KEY=sk-or-v1-...`
2. Deploy the edge function:
   `supabase functions deploy ai-map-columns`

### 4. Running the Frontend
```bash
cd frontend
npm install
npm run dev
```

## Features
- **Offline PWA Support:** Access your vault securely without an internet connection.
- **Teams & Shared Vaults:** Create groups and share passwords natively.
- **Enterprise Audit Logs:** Full transparency into vault activity (exports, reveals, deletions).
- **Smart AI Import:** AI-assisted column mapping (via Jev model) to easily import existing CSVs.
- **Support Module:** Built-in IT Support / Feedback reporting.

## Support
If you encounter any issues, use the "Internal Support & Feedback" form located in your account Settings.
