// Password strength (zxcvbn), loaded on demand. zxcvbn ships ~800 KB of word
// lists; importing it directly put all of that into the main app bundle that
// every visitor downloads before seeing any page.
import { useEffect, useState } from 'react';

type Zxcvbn = typeof import('zxcvbn');
let loading: Promise<Zxcvbn> | null = null;

export const loadZxcvbn = () =>
  (loading ??= import('zxcvbn').then((m) => ((m as unknown as { default?: Zxcvbn }).default ?? m) as Zxcvbn));

/** zxcvbn score 0-4 (0 for an empty password). */
export async function passwordScore(password: string) {
  if (!password) return 0;
  return (await loadZxcvbn())(password.slice(0, 100)).score;
}

/** Live strength score for a password field; 0 until the checker has loaded. */
export function usePasswordScore(password: string) {
  const [result, setResult] = useState({ password: '', score: 0 });
  useEffect(() => {
    if (!password) return;
    let current = true;
    passwordScore(password).then((score) => { if (current) setResult({ password, score }); });
    return () => { current = false; };
  }, [password]);
  if (!password) return 0;
  // While a new keystroke is being scored, keep showing the last result.
  return result.score;
}
