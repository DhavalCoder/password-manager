import { supabase } from './supabase';

export const getSmartColumnMapping = async (csvHeaders: string[]) => {
  try {
    const { data, error } = await supabase.functions.invoke('ai-map-columns', {
      body: { headers: csvHeaders }
    });

    if (error) {
      console.error("Edge function error:", error);
      let message = 'Failed to map columns via the AI service';
      if (error.context instanceof Response) {
        const payload = await error.context.clone().json().catch(() => null);
        if (typeof payload?.error === 'string') message = payload.error;
      }
      throw new Error(message);
    }

    return data;
  } catch (err) {
    console.error("Smart column mapping failed", err);
    throw err;
  }
};

export type AiService = { company: string; category: string };

/**
 * Sorts platform names the catalog doesn't know ("Mailbite.io", "capnel") into
 * a company + category. Sends the names only, never usernames, passwords or keys.
 */
export async function sortUnknownNames(names: string[]): Promise<Record<string, AiService>> {
  if (!names.length) return {};
  const { data, error } = await supabase.functions.invoke('ai-map-columns', { body: { names } });
  if (error) throw new Error('AI sorting is unavailable');
  return (data?.services ?? {}) as Record<string, AiService>;
}
