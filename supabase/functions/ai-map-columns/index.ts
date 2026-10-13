import "https://deno.land/x/xhr@0.1.0/mod.ts";
import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.7.1";

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

serve(async (req) => {
  // Handle CORS preflight
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  try {
    // 1. JWT Authentication Check
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      throw new Error("Unauthorized");
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    // Use the server-only credential to validate the caller's supplied token.
    // The anonymous-key path was rejecting valid sessions in production.
    const authValidationKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
      ?? Deno.env.get('SUPABASE_ANON_KEY')
      ?? '';
    if (!supabaseUrl || !authValidationKey) {
      throw new Error('Server configuration error (missing Supabase auth settings)');
    }

    const supabaseClient = createClient(supabaseUrl, authValidationKey);
    const accessToken = authHeader.replace(/^Bearer\s+/i, '');
    const { data: { user }, error: authError } = await supabaseClient.auth.getUser(accessToken);
    if (authError || !user) {
      throw new Error("Unauthorized");
    }

    // 2. Parse input (CSV headers ONLY)
    const { headers } = await req.json();
    if (!headers || !Array.isArray(headers) || headers.length > 100 || headers.some((header) => typeof header !== 'string' || header.length > 128)) {
      throw new Error("Invalid payload: expected an array of headers");
    }

    const groqApiKey = Deno.env.get('GROQ_API_KEY');
    if (!groqApiKey) {
      throw new Error("Server configuration error (missing GROQ_API_KEY)");
    }

    const aiModel = Deno.env.get('GROQ_MODEL') || "qwen/qwen3.8-27b";

    // 3. Call Groq securely. Only header names are sent; credential values
    // remain local and are encrypted in the browser before upload.
    const prompt = `You are an intelligent data mapping assistant.
I have a CSV file with the following headers: ${JSON.stringify(headers)}
I need to map these headers to my database schema which has the following fields:
- titleColumn
- usernameColumn
- passwordColumn
- apiKeyColumn
- secretKeyColumn
- phoneColumn
- urlColumn
- notesColumn
- descriptionColumn
- categoryColumn
- typeColumn
- projectColumn

Please return a JSON object where the keys are the schema fields (titleColumn, usernameColumn, passwordColumn, apiKeyColumn, secretKeyColumn, phoneColumn, urlColumn, notesColumn, descriptionColumn, categoryColumn, typeColumn, projectColumn) and the values are the corresponding exact header names from the CSV file. Keep API keys and secret keys separate. A phone-authentication field belongs in phoneColumn. If you cannot find a good match for a field, leave the value as an empty string. Only return valid JSON.`;

    const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${groqApiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: aiModel,
        temperature: 0,
        max_completion_tokens: 500,
        messages: [
          { role: "system", content: "You are a helpful assistant that outputs valid JSON." },
          { role: "user", content: prompt }
        ]
      })
    });

    if (!response.ok) {
      const errBody = await response.text();
      console.error("Groq API error:", errBody);
      throw new Error(`Groq mapping request failed (HTTP ${response.status})`);
    }

    const result = await response.json();
    const responseContent = result.choices[0]?.message?.content;
    
    // Attempt to extract JSON from markdown if necessary
    const jsonMatch = responseContent.match(/\{[\s\S]*\}/);
    if (!jsonMatch) {
      throw new Error('Failed to parse JSON from AI response: ' + responseContent);
    }
    
    const mapping = JSON.parse(jsonMatch[0]);

    return new Response(JSON.stringify(mapping), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: 200,
    });

  } catch (error) {
    const message = error instanceof Error ? error.message : "Unknown error";
    console.error("Error:", message);
    return new Response(JSON.stringify({ error: message }), {
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
      status: message === "Unauthorized" ? 401 : 400,
    });
  }
});
