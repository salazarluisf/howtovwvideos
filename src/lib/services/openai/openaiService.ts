import OpenAI from "openai";

export interface OpenAIAnalysisResponse {
  isHowToVWVideo: boolean;
  categories?: string[];
  vwTypes?: string[];
  tags?: string[];
  confidence?: number;
}

const openai = new OpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

export async function analyzeTranscriptWithOpenAI(
  transcript: string,
  existingCategoryNames: string[],
  availableVWTypeNames: string[],
  videoTitle: string,
): Promise<{
  success: boolean;
  data?: OpenAIAnalysisResponse;
  error?: string;
  usage?: {
    promptTokens?: number;
    completionTokens?: number;
    totalTokens?: number;
  };
  model?: string;
}> {
  if (!process.env.OPENAI_API_KEY) {
    console.error("OpenAI API key is not configured.");
    return {
      success: false,
      error: "OpenAI API key not configured on the server.",
    };
  }

  if (!transcript || transcript.trim() === "") {
    return { success: false, error: "Transcript is empty or not provided." };
  }

  const vwTypesString = availableVWTypeNames.join(", ");
  const categoriesString = existingCategoryNames.join(", ");

  const systemPrompt =
    'You classify vintage air-cooled Volkswagen how-to videos. Be concise and deterministic. Output strict JSON only. Use only allowed values. If content is not clearly instructional (how-to/tutorial/guide) AND not clearly about vintage air-cooled Volkswagens, return { "isHowToVWVideo": false }.';

  const userPrompt = `Allowed "vwTypes": [${vwTypesString}]
Allowed "categories": [${categoriesString}]

Return one of:
{ "isHowToVWVideo": false }
or
{
  "isHowToVWVideo": true,
  "vwTypes": ["<ALLOWED_NAME>"],
  "categories": ["<ALLOWED_NAME>"],
  "tags": ["<TAG_1>", "<TAG_2>", "<TAG_3>"],
  "confidence": 0.0
}

Rules:
- The video must be instructional (how-to/tutorial/guide/repair/install/adjust/fix). Opinion/history/overview alone does not qualify.
- The video must clearly concern vintage air-cooled Volkswagens (e.g., Beetle/Type 1, Bus/Type 2, Ghia, Thing, Type 3). If not clearly VW, return { "isHowToVWVideo": false }.
- Only use allowed names for vwTypes and categories (case-insensitive match to the lists).
- Prefer 1-2 vwTypes and 1-3 categories.
- Tags: up to 5, short (1-3 words), specific, no duplicates.

Examples (for guidance, do not copy):
- Qualifies: "How to adjust valves on a 1972 VW Beetle" → instructional + VW.
- Not how-to: "History of the Volkswagen Beetle" → return { "isHowToVWVideo": false }.
- Not VW: "How to change oil on a Honda Civic" → return { "isHowToVWVideo": false }.

Title: "${videoTitle}"
Text: "${transcript}"`;

  try {
    const completion = await openai.chat.completions.create({
      model: "gpt-4o-mini",
      temperature: 0,
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
      response_format: { type: "json_object" },
    });

    const content = completion.choices[0]?.message?.content;
    if (content) {
      try {
        const jsonData = JSON.parse(content) as OpenAIAnalysisResponse;
        if (typeof jsonData.isHowToVWVideo !== "boolean") {
          console.error(
            "OpenAI response missing 'isHowToVWVideo' boolean:",
            jsonData,
          );
          return {
            success: false,
            error:
              "Invalid JSON response structure from OpenAI (missing isHowToVWVideo).",
          };
        }
        type UsageShape =
          | {
              prompt_tokens?: number;
              completion_tokens?: number;
              total_tokens?: number;
            }
          | undefined;
        const usageRaw: UsageShape = (
          completion as unknown as { usage?: UsageShape }
        ).usage;
        const modelRaw: string | undefined = (
          completion as unknown as { model?: string }
        ).model;
        return {
          success: true,
          data: jsonData,
          usage: {
            promptTokens: usageRaw?.prompt_tokens,
            completionTokens: usageRaw?.completion_tokens,
            totalTokens: usageRaw?.total_tokens,
          },
          model: modelRaw,
        };
      } catch (parseError) {
        console.error(
          "Failed to parse OpenAI JSON response:",
          parseError,
          "Content:",
          content,
        );
        return {
          success: false,
          error: "Failed to parse JSON response from OpenAI.",
        };
      }
    } else {
      console.error("No content in OpenAI response:", completion);
      return { success: false, error: "No content in OpenAI response." };
    }
  } catch (error) {
    console.error("OpenAI API call failed:", error);
    let errorMessage = "An unexpected error occurred with the OpenAI API.";
    if (error instanceof OpenAI.APIError) {
      errorMessage = `OpenAI API Error: ${error.status} ${error.name} ${error.message}`;
    }
    return { success: false, error: errorMessage };
  }
}
