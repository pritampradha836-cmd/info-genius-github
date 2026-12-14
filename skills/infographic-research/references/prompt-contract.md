# Infographic Research Prompt & Parsing Contract

## Exact Prompt Output Sections

The `researchTopic` prompt requests three uppercase headers in order:

```text
SUMMARY:
[2-3 sentence spoken overview without markdown or inline citations]

FACTS:
- [Fact 1 with concrete detail or metric]
- [Fact 2 with concrete detail or metric]
- [Fact 3 with concrete detail or metric]
- [Fact 4 with concrete detail or metric]

IMAGE_PROMPT:
[16:9 infographic layout plan: title, subtitle, centerpiece diagram/chart, 3-4 visual sections, and color accents]
```

## Parsing Rules

1. **Summary:** Match `/SUMMARY:\s*([\s\S]*?)(?=FACTS:|IMAGE_PROMPT:|$)/i` and collapse excess whitespace.
   - Fallback: If empty and facts exist, synthesize `"Here is an overview of ${topic}. ${facts[0]}"`.
2. **Facts:** Match `/FACTS:\s*([\s\S]*?)(?=IMAGE_PROMPT:|$)/i`, split on `\n`, strip leading bullet symbols (`-`, `*`, `•`) and bold markers (`**`), filter empty lines, and keep at most `5` items.
3. **Image Prompt:** Match `/IMAGE_PROMPT:\s*([\s\S]*?)$/i`.
   - Fallback: `"Create a 16:9 educational infographic about ${topic}. ${levelInstr} ${styleInstr}"`.

## Grounding Extraction

- Read `response.candidates?.[0]?.groundingMetadata?.groundingChunks`.
- Only include entries with both `chunk.web.uri` and `chunk.web.title`.
- Deduplicate by `item.url` preserving first-seen order.
