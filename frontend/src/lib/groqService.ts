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
