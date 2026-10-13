import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Shield } from 'lucide-react';

export default function Legal() {
  return (
    <div className="min-h-screen bg-[#030303] text-white font-sans selection:bg-indigo-500/30">
      
      {/* Navigation */}
      <nav className="flex items-center justify-between p-6 max-w-7xl mx-auto border-b border-white/10">
        <Link to="/" className="flex items-center gap-2 hover:opacity-80 transition-opacity">
          <Shield className="text-indigo-500" size={24} />
          <span className="text-lg font-serif font-bold tracking-tight">VaultGuru<span className="text-indigo-500">.</span></span>
        </Link>
        <Link to="/" className="inline-flex items-center gap-2 text-white/40 hover:text-white transition-colors font-display uppercase tracking-widest text-[10px]">
          <ArrowLeft size={12} /> Back to Home
        </Link>
      </nav>

      <div className="max-w-3xl mx-auto px-6 py-16 space-y-16">
        
        <section>
          <h1 className="text-4xl font-serif font-bold mb-8">Legal & Privacy Center</h1>
          <p className="text-white/60 leading-relaxed text-lg mb-8">
            At VaultGuru, we believe privacy is a fundamental human right. Our zero-knowledge architecture means we could not read your data even if we were legally forced to.
          </p>
        </section>

        <section>
          <h2 className="text-2xl font-serif font-bold mb-4">Terms of Service</h2>
          <div className="prose prose-invert prose-p:text-white/60 prose-h3:text-white/90">
            <p>Last updated: October 2026</p>
            <h3>1. Acceptance of Terms</h3>
            <p>By accessing and using VaultGuru, you agree to be bound by these Terms of Service. If you do not agree to these terms, please do not use our service.</p>
            <h3>2. Zero-Knowledge Guarantee</h3>
            <p>VaultGuru is provided "as is". Because we use true client-side encryption, we have absolutely no ability to recover your Master Password or your data if you lose your keys. You are solely responsible for maintaining your Master Password and Recovery Key.</p>
            <h3>3. Acceptable Use</h3>
            <p>You agree not to use the service for any illegal activities or to store illegal material. We reserve the right to terminate accounts that violate these terms, though we cannot see the contents of your vault to verify it.</p>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-serif font-bold mb-4">Privacy Policy & Cookie Consent</h2>
          <div className="prose prose-invert prose-p:text-white/60 prose-h3:text-white/90">
            <p>Last updated: October 2026</p>
            <h3>1. What we collect</h3>
            <p>We collect your email address for authentication and communication purposes. We collect cryptographic blobs (ciphertexts) representing your passwords, which are mathematically unreadable by us.</p>
            <h3>2. Cookies</h3>
            <p>We use essential cookies and local storage (IndexedDB) solely to keep you logged in and to enable offline PWA support. We do not use third-party tracking or advertising cookies. <strong>By using VaultGuru, you consent to these essential operational cookies.</strong></p>
            <h3>3. Data Sharing</h3>
            <p>We do not sell, rent, or share your personal information with third parties. Your encrypted data resides on secure servers provided by Supabase.</p>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-serif font-bold mb-4">GDPR & Data Export</h2>
          <div className="prose prose-invert prose-p:text-white/60 prose-h3:text-white/90">
            <p>Under GDPR and DPDP, you have the right to data portability and the "Right to be Forgotten".</p>
            <ul>
              <li><strong>Export:</strong> You can export your entire decrypted vault as a CSV file directly from your Dashboard at any time.</li>
              <li><strong>Deletion:</strong> You can permanently erase all your data using the "Nuke Vault" feature in your Dashboard, or delete your account entirely in the Settings panel. This physically drops the rows from our database.</li>
            </ul>
          </div>
        </section>

        <section>
          <h2 className="text-2xl font-serif font-bold mb-4">Responsible Disclosure (security.txt)</h2>
          <div className="bg-white/5 border border-white/10 p-6 rounded-2xl font-mono text-sm text-white/70 whitespace-pre">
{`Contact: mailto:security@vaultguru.app
Expires: 2027-10-07T00:00:00.000Z
Encryption: https://vaultguru.app/pgp-key.txt
Acknowledgments: https://vaultguru.app/hall-of-fame
Preferred-Languages: en`}
          </div>
          <p className="text-white/60 mt-4 text-sm">
            If you find a security vulnerability, please contact us immediately. We operate a bug bounty program for critical vulnerabilities regarding our cryptographic implementation.
          </p>
        </section>

      </div>
    </div>
  );
}
