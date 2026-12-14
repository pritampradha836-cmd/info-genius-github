---
name: infographic-research
description: Perform Google Search-grounded topic research using Gemini to extract spoken-friendly executive summaries, verified facts, structured 16:9 infographic layout briefs, and deduplicated citation URLs. Use when adding, modifying, or debugging topic research, fact parsing, multilingual research, or source attribution in InfoGenius Vision.
license: Apache-2.0
compatibility: Requires Node.js 18+, Express, @google/genai >= 2.29.1, and GEMINI_API_KEY configured on the server.
metadata:
  author: infogenius-team
  version: "1.0.0"
  package: infogenius-vision
  category: research-and-grounding
---

# Infographic Research Skill

Follow the global rules in `../../shared/infogenius-standards.md` and the exact output contract in `references/prompt-contract.md`.

## When to Use This Skill

Activate this skill when:
- Updating the topic research pipeline in `server/geminiIntegration.ts` (`researchTopic`).
- Adjusting audience complexity instructions (`Elementary`, `High School`, `College`, `Expert`) or language localization.
- Modifying how `SUMMARY`, `FACTS`, `IMAGE_PROMPT`, or Google Search `groundingChunks` are parsed or rendered in `components/SearchResults.tsx`.

## Procedure

1. **Validate Inputs Server-Side:**
   - Accept `{ topic, level, style, language }` via `POST /api/infographic/research` in `server.ts`.
   - Reject empty `topic` strings with HTTP `400` and trim/cap length to `300` characters.

2. **Invoke Search-Grounded Gemini Generation:**
   - Call `ai.models.generateContent` on `gemini-4-hydrogen` with:
     - `tools: [{ googleSearch: {} }]`
     - `thinkingConfig: { thinkingLevel: ThinkingLevel.LOW }` for low-latency factual synthesis.
   - Instruct the model to write `SUMMARY` and `FACTS` in the requested `language` and register so they read naturally when narrated aloud.

3. **Parse Structured Output Safely:**
   - Extract `SUMMARY`, `FACTS` (up to 5 clean bullet points stripped of markdown markers like `**` or leading `-`/`*`/`•`), and `IMAGE_PROMPT` using the regex rules in `references/prompt-contract.md`.
   - Always provide a deterministic fallback for `summary` and `imagePrompt` if a heading is omitted, without fabricating external citations.

4. **Extract and Deduplicate Grounding Citations:**
   - Read `response.candidates?.[0]?.groundingMetadata?.groundingChunks`.
   - Collect `{ title, url }` pairs where both `chunk.web?.uri` and `chunk.web?.title` are present.
   - Deduplicate by `url` via `Map`.
   - In `components/SearchResults.tsx`, validate that every rendered link begins with `http://` or `https://` before assigning `href`.

5. **Preserve Research Context Across App State:**
   - Attach `topic`, `summary`, `facts`, and `searchResults` onto each `GeneratedImage` in `App.tsx` so refinements and Session Archive restores retain full narration and source links.
