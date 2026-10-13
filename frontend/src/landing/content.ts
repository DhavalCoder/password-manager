// Single source for landing copy that is also emitted as structured data
// (JSON-LD) at prerender time. Every claim here must be true of the product.

export const SITE = {
  name: 'VaultGuru',
  url: 'https://valutguru.web.app',
  title: 'VaultGuru: Encrypted password manager for agencies & freelancers',
  description:
    'Keep every client login, API key and 2FA code in one end-to-end encrypted vault. Organize by client, share with your team, import spreadsheets in minutes. Free during early access.',
};

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Is VaultGuru really free?',
    a: 'Yes. Everything is free while VaultGuru is in early access, with no credit card and no item limits.',
  },
  {
    q: 'Can VaultGuru see my passwords?',
    a: 'No. Items are encrypted in your browser with AES-256-GCM before they are uploaded, using a key that only your master password can unlock. We store ciphertext we cannot read. That includes titles, usernames, URLs, notes, and client and category names.',
  },
  {
    q: 'What happens if I forget my master password?',
    a: 'We cannot reset it or recover your vault, because we never have the key. That is the trade-off of zero-knowledge encryption. Choose a master password you will remember, and keep an exported backup somewhere safe.',
  },
  {
    q: 'How does spreadsheet import work, and what is sent to the AI?',
    a: 'Upload a CSV, Excel or JSON export (Chrome, Bitwarden, LastPass, 1Password CSV or your own sheet). Only the column names are sent to the AI to suggest which column is the password, username and so on. You review the mapping, and every value is encrypted on your device before upload.',
  },
  {
    q: 'How do I share credentials with my team?',
    a: 'Create a team vault and invite colleagues. Each member gets their own copy of the team key, encrypted for them, so nobody shares a master password. Members can be read-only or admins, and removing someone re-encrypts the team with a new key.',
  },
  {
    q: 'Can I export my data?',
    a: 'Yes. Export your whole vault to CSV at any time after confirming your master password.',
  },
  {
    q: 'Does it work on my phone or offline?',
    a: 'VaultGuru runs in any modern browser and can be installed as an app from your browser. Your last synced vault stays available (read-only) when you are offline. There is no browser extension or native mobile app yet.',
  },
];
