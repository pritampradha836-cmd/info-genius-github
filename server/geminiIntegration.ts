/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import { GoogleGenAI, ThinkingLevel } from "@google/genai";
import type {
  ComplexityLevel,
  Language,
  ResearchResult,
  SearchResultItem,
  VisualStyle,
} from "../types";

// Free-tier compatible Gemini model for search-grounded research and SVG infographic generation
const MODEL_NAME = "gemini-4-hydrogen";

let cachedClient: GoogleGenAI | null = null;
let cachedKey: string | undefined;

const getGeminiClient = (): GoogleGenAI => {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new GeminiIntegrationError(
      "Gemini API key is not configured. Please add your GEMINI_API_KEY in Settings > Secrets.",
      503
    );
  }

  if (!cachedClient || cachedKey !== apiKey) {
    cachedClient = new GoogleGenAI({
      apiKey,
      httpOptions: {
        headers: {
          "User-Agent": "aistudio-build",
        },
      },
    });
    cachedKey = apiKey;
  }

  return cachedClient;
};

export class GeminiIntegrationError extends Error {
  status: number;
  constructor(message: string, status = 500) {
    super(message);
    this.name = "GeminiIntegrationError";
    this.status = status;
  }
}

const mapUpstreamError = (error: unknown, fallbackMessage: string): GeminiIntegrationError => {
  if (error instanceof GeminiIntegrationError) {
    return error;
  }

  const errObj = error as { status?: number; code?: number; message?: string };
  const rawMessage = errObj?.message || fallbackMessage;
  const status = Number(errObj?.status || errObj?.code) || 500;

  if (
    status === 401 ||
    status === 403 ||
    /API_KEY_INVALID|PERMISSION_DENIED/i.test(rawMessage)
  ) {
    return new GeminiIntegrationError(
      "Unable to authenticate with Gemini. Please check your GEMINI_API_KEY in Settings > Secrets.",
      403
    );
  }

  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate limit/i.test(rawMessage)) {
    return new GeminiIntegrationError(
      "Free-tier rate limit reached. Please wait a moment and try again.",
      429
    );
  }

  return new GeminiIntegrationError(rawMessage, status >= 400 && status < 600 ? status : 500);
};

async function withRetry<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (error) {
      lastError = error;
      const mapped = mapUpstreamError(error, "Request failed.");
      const isRetryable = mapped.status === 429 || mapped.status >= 500;
      if (!isRetryable || attempt === maxAttempts) {
        throw mapped;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * attempt));
    }
  }
  throw mapUpstreamError(lastError, "Request failed.");
}

const getLevelInstruction = (level: ComplexityLevel): string => {
  switch (level) {
    case "Elementary":
      return "Target Audience: Elementary School (Ages 6-10). Tone: Friendly, bright, simple, easy-to-read labels, playful icons, minimal text.";
    case "High School":
      return "Target Audience: High School. Tone: Clear textbook visual. Crisp diagrams, structured sections, clear data callouts and labels.";
    case "College":
      return "Target Audience: University. Tone: Academic editorial infographic. Data-rich comparisons, structured metrics, precise terminology.";
    case "Expert":
      return "Target Audience: Industry Expert. Tone: Technical schematic & analytical brief. Dense visual architecture, precise annotations, structured KPIs.";
    default:
      return "Target Audience: General Public. Tone: Clear, engaging, and informative.";
  }
};

const getStyleInstruction = (style: VisualStyle): string => {
  switch (style) {
    case "Minimalist":
      return "Visual Theme: Bauhaus Minimalist. Warm off-white background (#F8FAFC), bold geometric shapes, crisp Swiss grid, 2-3 restrained accent colors (#0F172A, #0284C7, #F59E0B), generous negative space.";
    case "Realistic":
      return "Visual Theme: High-Contrast Editorial Studio. Rich layered dark slate gradients (#0B1120 to #1E293B), subtle lighting glows, polished glassmorphic metric cards, crisp silver & sky-blue highlights.";
    case "Cartoon":
      return "Visual Theme: Graphic Novel / Educational Comic. Vibrant warm backdrop (#FFFBEB), bold dark outlines (#1E293B stroke-width 3), expressive flat vector illustrations, punchy teal, coral, and amber accents.";
    case "Vintage":
      return "Visual Theme: 19th-Century Scientific Lithograph. Aged parchment backdrop (#F5EFE0), deep sepia ink (#2C1E14), engraved double borders, muted botanical olive & rust accents, classic serif headers.";
    case "Futuristic":
      return "Visual Theme: Cyberpunk Data HUD. Deep obsidian background (#050B14), subtle coordinate grid lines, glowing cyan (#06B6D4) and violet (#8B5CF6) wireframe accents, holographic stat readouts.";
    case "3D Render":
      return "Visual Theme: Isometric Layered Studio. Soft gradient backdrop (#EEF2FF to #E0F2FE), clean isometric blocks with layered depth shadows, smooth pastel-to-vivid indigo, cyan, and coral surfaces.";
    case "Sketch":
      return "Visual Theme: Technical Blueprint. Classic blueprint navy (#0C2340), subtle engineering grid lines (#1D4ED8 opacity 0.25), crisp white & light cyan line-art schematics, technical callout ticks.";
    default:
      return "Visual Theme: Modern Scientific Editorial. Deep twilight slate canvas (#0F172A), luminous cyan (#22D3EE), indigo (#818CF8), and amber (#FBBF24) accents, crisp data cards, custom vector diagrams.";
  }
};

const sanitizeSvgMarkup = (rawText: string): string => {
  let cleaned = rawText.trim();

  // Remove markdown code fences if present
  cleaned = cleaned.replace(/^```(?:svg|xml|html)?\s*/i, "").replace(/\s*```$/i, "").trim();

  // Extract the <svg ...>...</svg> block
  const svgMatch = cleaned.match(/<svg[\s\S]*?<\/svg>/i);
  if (!svgMatch) {
    throw new GeminiIntegrationError(
      "The model did not return a valid SVG infographic. Please try generating again.",
      502
    );
  }

  let svg = svgMatch[0];

  // Strip unsafe tags and inline event handlers
  svg = svg
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<foreignObject[\s\S]*?<\/foreignObject>/gi, "")
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, "")
    .replace(/(?:href|xlink:href)\s*=\s*["']\s*javascript:[^"']*["']/gi, "");

  // Ensure XML namespace, explicit 1600x900 dimensions, and viewBox on root <svg>
  svg = svg.replace(/<svg\b([^>]*)>/i, (_full, attrs: string) => {
    let nextAttrs = attrs;
    if (!/\bxmlns\s*=/i.test(nextAttrs)) {
      nextAttrs += ' xmlns="http://www.w3.org/2000/svg"';
    }
    if (!/\bviewBox\s*=/i.test(nextAttrs)) {
      nextAttrs += ' viewBox="0 0 1600 900"';
    }
    if (/\bwidth\s*=/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/\bwidth\s*=\s*(?:"[^"]*"|'[^']*')/i, 'width="1600"');
    } else {
      nextAttrs += ' width="1600"';
    }
    if (/\bheight\s*=/i.test(nextAttrs)) {
      nextAttrs = nextAttrs.replace(/\bheight\s*=\s*(?:"[^"]*"|'[^']*')/i, 'height="900"');
    } else {
      nextAttrs += ' height="900"';
    }
    return `<svg${nextAttrs}>`;
  });

  // Escape stray bare ampersands that would break strict XML/SVG rendering
  svg = svg.replace(/&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);)/g, "&amp;");

  return svg;
};

const svgToDataUrl = (svgMarkup: string): string => {
  const base64 = Buffer.from(svgMarkup, "utf-8").toString("base64");
  return `data:image/svg+xml;base64,${base64}`;
};

const decodeSvgDataUrl = (dataUrl: string): string | null => {
  const base64Match = dataUrl.match(/^data:image\/svg\+xml;base64,(.+)$/i);
  if (base64Match) {
    return Buffer.from(base64Match[1], "base64").toString("utf-8");
  }
  const utf8Match = dataUrl.match(/^data:image\/svg\+xml(?:;charset=[^,]+)?,(.+)$/i);
  if (utf8Match) {
    return decodeURIComponent(utf8Match[1]);
  }
  return null;
};

export async function researchTopic(params: {
  topic: string;
  level: ComplexityLevel;
  style: VisualStyle;
  language: Language;
}): Promise<ResearchResult> {
  const { topic, level, style, language } = params;
  const levelInstr = getLevelInstruction(level);
  const styleInstr = getStyleInstruction(style);

  const prompt = `
You are an expert visual researcher and infographic planner.
Research the topic: "${topic}" using Google Search to gather accurate, up-to-date facts and statistics.

Context:
${levelInstr}
${styleInstr}
Language: ${language}

Write SUMMARY and FACTS in ${language}, tailored to the target audience so they read clearly aloud.

Respond in this EXACT structure:

SUMMARY:
[A clear, engaging 2-3 sentence overview of "${topic}" without markdown or citations.]

FACTS:
- [Fact 1 with concrete detail or metric]
- [Fact 2 with concrete detail or metric]
- [Fact 3 with concrete detail or metric]
- [Fact 4 with concrete detail or metric]

IMAGE_PROMPT:
[A structured visual layout plan for a 16:9 infographic: main title, subtitle, centerpiece diagram/chart idea, 3-4 key visual sections, and color accents.]
`.trim();

  return withRetry(async () => {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        tools: [{ googleSearch: {} }],
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });

    const text = response.text || "";

    const summaryMatch = text.match(/SUMMARY:\s*([\s\S]*?)(?=FACTS:|IMAGE_PROMPT:|$)/i);
    const parsedSummary = summaryMatch ? summaryMatch[1].replace(/\s+/g, " ").trim() : "";

    const factsMatch = text.match(/FACTS:\s*([\s\S]*?)(?=IMAGE_PROMPT:|$)/i);
    const factsRaw = factsMatch ? factsMatch[1].trim() : "";
    const facts = factsRaw
      .split("\n")
      .map((line) => line.replace(/^[-*•]\s*/, "").replace(/\*\*/g, "").trim())
      .filter((line) => line.length > 0)
      .slice(0, 5);

    const summary =
      parsedSummary ||
      (facts.length > 0
        ? `Here is an overview of ${topic}. ${facts[0]}`
        : `An educational visual overview exploring key concepts of ${topic}.`);

    const promptMatch = text.match(/IMAGE_PROMPT:\s*([\s\S]*?)$/i);
    const imagePrompt = promptMatch
      ? promptMatch[1].trim()
      : `Create a 16:9 educational infographic about ${topic}. ${levelInstr} ${styleInstr}`;

    const searchResults: SearchResultItem[] = [];
    const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks;
    if (chunks) {
      for (const chunk of chunks) {
        if (chunk.web?.uri && chunk.web?.title) {
          searchResults.push({
            title: chunk.web.title,
            url: chunk.web.uri,
          });
        }
      }
    }

    const uniqueResults = Array.from(
      new Map(searchResults.map((item) => [item.url, item])).values()
    );

    return {
      imagePrompt,
      summary,
      facts,
      searchResults: uniqueResults,
    };
  });
}

export async function generateInfographicVisual(params: {
  topic: string;
  imagePrompt: string;
  summary?: string;
  facts?: string[];
  level: ComplexityLevel;
  style: VisualStyle;
  language: Language;
}): Promise<{ dataUrl: string }> {
  const { topic, imagePrompt, summary, facts = [], level, style, language } = params;
  const levelInstr = getLevelInstruction(level);
  const styleInstr = getStyleInstruction(style);

  const factsSection =
    facts.length > 0
      ? facts.map((fact, idx) => `${idx + 1}. ${fact}`).join("\n")
      : `Present 4 concise verified insights about ${topic}.`;

  const prompt = `
You are a world-class editorial infographic designer and SVG illustrator.
Create a complete, self-contained, publication-grade 16:9 SVG infographic for the topic: "${topic}".

${levelInstr}
${styleInstr}
Language for ALL text labels: ${language}

Research Summary:
${summary || `Concise visual explanation of ${topic}.`}

Verified Facts to Visualize:
${factsSection}

Visual Design Plan:
${imagePrompt}

STRICT SVG REQUIREMENTS:
1. Output ONLY raw valid XML SVG markup starting with <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900"> and ending with </svg>. No markdown fences, no commentary.
2. Design a balanced, magazine-quality 16:9 layout (1600×900):
   - Top Header Band (y: 0..145): Bold title, concise subtitle, and audience/category tag.
   - Left/Center Visual Hero Diagram (approx x: 60..920, y: 175..790): Custom illustrated vector diagram, process flow, timeline, comparative bar/donut chart, or labeled schematic specific to "${topic}" using clean SVG paths, circles, polygons, gradients, arrows, and callout pins.
   - Right Insights Column (approx x: 960..1540, y: 175..790): 3-4 well-spaced rounded insight cards displaying the verified facts with custom mini-icons, numbered badges, and bold key figures.
   - Footer Bar (y: 830..880): Clean divider line and subtle topic takeaway strip.
3. Typography & Readability:
   - Use font-family="'Space Grotesk', 'Inter', system-ui, -apple-system, sans-serif" (or Georgia/serif for Vintage).
   - Keep text lines SHORT and wrap long text cleanly with multiple <tspan x="..." dy="..."> elements (max ~42 chars per line inside cards) so text NEVER overflows boxes or overlaps adjacent elements.
   - Ensure strong foreground/background contrast.
4. Pure self-contained vector SVG only:
   - Use <defs> with linearGradient / radialGradient / subtle drop shadows for polish.
   - NO <script>, NO <foreignObject>, NO external image URLs, NO event handlers.
   - Escape all ampersands as &amp;.
`.trim();

  return withRetry(async () => {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      },
    });

    const svgMarkup = sanitizeSvgMarkup(response.text || "");
    return { dataUrl: svgToDataUrl(svgMarkup) };
  });
}

export async function editInfographicVisual(params: {
  currentImageData: string;
  editInstruction: string;
  level?: ComplexityLevel;
  style?: VisualStyle;
  language?: Language;
}): Promise<{ dataUrl: string }> {
  const { currentImageData, editInstruction, level = "High School", style = "Default", language = "English" } = params;
  const decodedSvg = decodeSvgDataUrl(currentImageData);

  const prompt = decodedSvg
    ? `
You are an expert SVG infographic designer.
Modify the existing 16:9 SVG infographic according to the user's refinement instruction while keeping all existing verified information crisp, well-aligned, and legible.

User Refinement Instruction:
"${editInstruction}"

Context:
${getLevelInstruction(level)}
${getStyleInstruction(style)}
Language: ${language}

Current SVG Markup:
${decodedSvg}

STRICT RULES:
- Return ONLY the complete updated raw <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1600 900" width="1600" height="900">...</svg> markup.
- Do not include markdown fences or explanations.
- Keep text cleanly wrapped with <tspan> so nothing overlaps or clips.
- No <script>, no <foreignObject>, no external image URLs, and escape ampersands as &amp;.
`.trim()
    : `
Create an updated 16:9 SVG infographic (viewBox="0 0 1600 900" width="1600" height="900") incorporating this request: "${editInstruction}".
${getLevelInstruction(level)}
${getStyleInstruction(style)}
Language: ${language}
Return ONLY valid raw <svg>...</svg> markup with no markdown fences, no <script>, and no external image URLs.
`.trim();

  return withRetry(async () => {
    const ai = getGeminiClient();
    const response = await ai.models.generateContent({
      model: MODEL_NAME,
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
      },
    });

    const svgMarkup = sanitizeSvgMarkup(response.text || "");
    return { dataUrl: svgToDataUrl(svgMarkup) };
  });
}
