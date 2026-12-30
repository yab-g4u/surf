import { GoogleGenAI } from "@google/genai";

let cachedClient: GoogleGenAI | null = null;
let quotaCooldownUntilMs = 0;

export function hasGeminiApiKey(): boolean {
  return Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY.trim().length > 0);
}

export function isGeminiQuotaCoolingDown(): boolean {
  return Date.now() < quotaCooldownUntilMs;
}

export function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY is not configured on the server.");
  }
  if (!cachedClient) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: { "User-Agent": "aistudio-build" },
        timeout: 9000
      }
    });
  }
  return cachedClient;
}

export interface GroundedSource {
  url: string;
  title: string;
  domain: string;
}

export function extractUrlCitations(interaction: {
  steps?: Array<{
    type?: string;
    content?: Array<{
      type?: string;
      annotations?: Array<{
        type?: string;
        url?: string;
        title?: string;
      }>;
    }>;
  }>;
}): GroundedSource[] {
  const seen = new Set<string>();
  const sources: GroundedSource[] = [];

  for (const step of interaction.steps ?? []) {
    if (step.type !== "model_output") continue;
    for (const block of step.content ?? []) {
      if (block.type !== "text") continue;
      for (const ann of block.annotations ?? []) {
        if (ann.type === "url_citation" && ann.url && !seen.has(ann.url)) {
          try {
            const parsed = new URL(ann.url);
            if (parsed.protocol !== "https:" && parsed.protocol !== "http:") continue;
            seen.add(ann.url);
            sources.push({
              url: ann.url,
              title: ann.title?.trim() || parsed.hostname.replace(/^www\./, ""),
              domain: parsed.hostname.replace(/^www\./, "").toLowerCase()
            });
          } catch {
            // Skip invalid URLs
          }
        }
      }
    }
  }

  return sources;
}

export async function runWithSearchGrounding(
  prompt: string,
  systemInstruction?: string
): Promise<{ text: string; sources: GroundedSource[] }> {
  if (isGeminiQuotaCoolingDown()) {
    throw new Error("Gemini API quota exceeded (429). Retry after cooldown or check Settings > Secrets.");
  }

  const ai = getGeminiClient();

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: "gemini-helium",
        input: prompt,
        system_instruction: systemInstruction,
        tools: [{ type: "google_search" }],
        generation_config: { thinking_level: "low" },
        store: false
      }),
      new Promise<never>((_, reject) =>
        setTimeout(() => reject(new Error("Google Search grounding timed out")), 10000)
      )
    ]);

    const text = interaction.output_text?.trim() ?? "";
    const sources = extractUrlCitations(interaction as any);
    return { text, sources };
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    if (msg.includes("429") || msg.toLowerCase().includes("quota") || msg.includes("RESOURCE_EXHAUSTED")) {
      quotaCooldownUntilMs = Date.now() + 2 * 60 * 1000;
      throw new Error("Gemini API quota exceeded (429). Live results are still returned from direct developer APIs.");
    }
    throw err;
  }
}
