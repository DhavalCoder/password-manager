import toast from 'react-hot-toast';
import { logActivity } from './supabase';

const CLEAR_AFTER_MS = 30_000;

/** Copies a secret, then clears the clipboard after 30s if it still holds that secret. */
export async function copySecret(text: string, label: string) {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    toast.error('Clipboard access was blocked by the browser.');
    return;
  }
  toast.success(`${label} copied. Clipboard clears in 30s.`);
  logActivity('Copied to Clipboard', 'field', undefined, { label });
  setTimeout(async () => {
    try {
      if ((await navigator.clipboard.readText()) === text) await navigator.clipboard.writeText('');
    } catch {
      // Reading the clipboard needs focus/permission; never wipe something the user copied since.
    }
  }, CLEAR_AFTER_MS);
}
