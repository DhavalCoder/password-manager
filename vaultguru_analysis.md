# VaultGuru - Project Analysis

## 1. Overview
**VaultGuru** is a secure, full-stack password manager designed to store, manage, and share credentials securely. Based on the analysis of the `d:\password-manager` directory, the project has evolved from a traditional server-based architecture (as documented in the original `README.md`) to a modern **serverless, Zero-Knowledge architecture** utilizing Supabase and React.

## 2. Architecture Shift: Legacy vs. Current State
- **Original Architecture (Per README):** A Python FastAPI backend with SQLAlchemy, Alembic migrations, and AES-256-GCM encryption performed on the server.
- **Current Architecture (Actual Codebase):** The FastAPI backend has been entirely replaced. The application now runs on a serverless stack using **Supabase** for database and authentication, with encryption handled **purely on the client side** (Zero-Knowledge model). 

## 3. Technology Stack
### Frontend
- **Framework:** React 19 + TypeScript, built with Vite.
- **Routing:** React Router v7.
- **Styling & UI:** Tailwind CSS, Material UI (MUI), and custom glassmorphism effects.
- **Animations:** Framer Motion (for `TiltCard` hover effects, page transitions).
- **Icons:** Lucide React.
- **Data parsing:** PapaParse for CSV import/export.

### Backend & Database
- **BaaS (Backend as a Service):** Supabase (PostgreSQL database, Row Level Security, Auth).
- **Edge Functions:** Supabase Deno Edge functions (e.g., `send-share-email` which uses the Resend API to dispatch notification emails when credentials are shared).

### AI Integration
- **Groq AI:** Integrated via the `groq-sdk`. It uses a compound model for "Smart Column Mapping" to automatically deduce which headers in a user's uploaded CSV correspond to database fields (username, password, URL, notes).

## 4. How It Works (Core Mechanisms)

### Authentication
Authentication is handled by Supabase Auth (`AuthContext.tsx`). The application listens for auth state changes and stores session tokens, creating a protected routing layer (`<ProtectedRoute>`).

### Zero-Knowledge Client-Side Encryption
Unlike traditional password managers that encrypt data on the server, VaultGuru employs a zero-knowledge architecture:
1. When the user logs in, they are prompted for a **Master Vault Key**.
2. This key is temporarily stored in browser `sessionStorage` and is **never transmitted to the server**.
3. In `src/lib/crypto.ts`, the Web Crypto API (`window.crypto.subtle`) converts the Master Key into a cryptographic key using SHA-256 hashing.
4. Data (passwords and secure notes) is encrypted in the browser using **AES-GCM** with a randomized 12-byte Initialization Vector (IV).
5. Only the resulting ciphertext (Base64 encoded) is saved to the Supabase database. When fetching records, the browser decrypts them on the fly. 

### Smart CSV Import
When a user imports a CSV of passwords, the `handleImport` function in `Dashboard.tsx` uses PapaParse to read the file. It then sends the CSV headers to the Groq AI (`getSmartColumnMapping` in `groqService.ts`), which intelligently maps arbitrary CSV columns (e.g., "login", "site") to the app's internal fields (username, access_url) before encrypting and uploading them to Supabase.

### Interactive UI
- **TiltCards:** The `Dashboard.tsx` utilizes Framer Motion to create 3D tilt effects when hovering over credential cards.
- **Reveal/Copy:** Passwords are obfuscated by default but can be toggled (`Eye`/`EyeOff` icons) and copied directly to the clipboard, which also logs an "Activity" event in the database.
- **Nuke Vault:** An emergency feature that allows users to wipe their entire database by confirming with a specific keyword.

## 5. Folder Structure Summary

```text
password-manager/
├── frontend/                 # React application
│   ├── src/
│   │   ├── components/       # Reusable UI components (Forms, Layout, AnimatedBackground)
│   │   ├── context/          # AuthContext for managing user sessions
│   │   ├── lib/              # Core logic: API, crypto (AES-GCM), Groq AI, Supabase client
│   │   ├── pages/            # Page views (Dashboard, Login, Inbox, Categories, etc.)
│   │   ├── App.tsx           # Main router & provider wrapper
│   │   └── main.tsx          # React entry point
│   ├── package.json          # Frontend dependencies
│   └── vite.config.ts        # Vite build configuration
├── supabase/                 # Supabase configuration & Edge functions
│   └── functions/
│       └── send-share-email/ # Deno script that emails users via Resend API
├── README.md                 # Legacy documentation (describing the old FastAPI backend)
└── generate_csv.js           # Utility script
```

## 6. Recommendations & Next Steps
- **Documentation Update:** The root `README.md` should be updated to reflect the Supabase and Client-Side encryption architecture, removing FastAPI instructions.
- **Security Audit:** Ensure that the `sessionStorage` mechanism for the Master Key is well-protected against Cross-Site Scripting (XSS), as any malicious script could potentially read the key from the session.
