---
name: svg-infographic-generator
description: Generate and iteratively edit publication-grade, self-contained 16:9 (1600x900) vector SVG infographics using free-tier Gemini models with strict XML/SVG sanitization and theme-aware composition. Use when building, styling, refining, or securing SVG infographic generation and visual editing flows in InfoGenius Vision.
license: Apache-2.0
compatibility: Requires Node.js 18+, @google/genai >= 2.29.1, and GEMINI_API_KEY configured on the server.
metadata:
  author: infogenius-team
  version: "1.0.0"
  package: infogenius-vision
  category: visual-generation
---

# SVG Infographic Generator Skill

Follow the shared standards in `../../shared/infogenius-standards.md` and the theme specifications in `references/visual-themes.md`.

## When to Use This Skill

Activate this skill when:
- Modifying `generateInfographicVisual` or `editInfographicVisual` in `server/geminiIntegration.ts`.
- Adding or customizing any of the 8 `VisualStyle` presets or 4 `ComplexityLevel` visual layouts.
- Updating SVG sanitization, base64 encoding/decoding, or interactive zoom/refinement UI in `components/Infographic.tsx`.

## Procedure

1. **Enforce Fixed 16:9 Editorial Canvas:**
   - Generate self-contained XML SVG markup with `xmlns="http://www.w3.org/2000/svg"`, `viewBox="0 0 1600 900"`, `width="1600"`, and `height="900"`.
   - Structure the canvas into four clear bands:
     - **Top Header Band (`y: 0..145`):** Title, concise subtitle, and audience badge.
     - **Left/Center Hero Diagram (`x: 60..920, y: 175..790`):** Topic-specific vector diagram, process flow, timeline, comparative chart, or labeled schematic.
     - **Right Insights Column (`x: 960..1540, y: 175..790`):** 3–4 well-spaced insight cards presenting the researched facts with icons and numbered callouts.
     - **Footer Bar (`y: 830..880`):** Divider line and concise takeaway strip.
   - Require `<tspan x="..." dy="...">` line wrapping (max ~42 characters per line inside cards) so text never clips or overlaps.

2. **Sanitize All Returned SVG Markup (`sanitizeSvgMarkup`):**
   - Strip markdown code fences (` ```svg ` / ` ```xml ` / ` ``` `) and extract `<svg ...>...</svg>`. Throw a `502` `GeminiIntegrationError` if no valid `<svg>` block exists.
   - Strip `<script>...</script>`, `<foreignObject>...</foreignObject>`, inline `on*` event attributes, and `javascript:` `href`/`xlink:href` values.
   - Guarantee `xmlns`, `viewBox="0 0 1600 900"`, `width="1600"`, and `height="900"` on the root `<svg>` tag (explicit pixel width and height are required for reliable cross-browser `<canvas>` rasterization during PNG/PDF export).
   - Escape bare `&` characters into `&amp;` while preserving existing XML entities (`&amp;`, `&lt;`, `&gt;`, `&quot;`, `&apos;`, numeric entities).

3. **Encode & Decode Cleanly:**
   - Convert sanitized UTF-8 SVG markup to `data:image/svg+xml;base64,...` via `Buffer.from(svgMarkup, "utf-8").toString("base64")`.
   - For iterative refinements (`editInfographicVisual`), decode the existing base64 SVG back to UTF-8, include it alongside the user's `editInstruction`, `level`, `style`, and `language`, and re-sanitize the updated SVG.

4. **Maintain Viewer UX (`components/Infographic.tsx`):**
   - Render the infographic inside an inner `overflow-hidden rounded-2xl` frame while keeping the top-right action bar (`Maximize2` + `DownloadMenu`) in the outer `relative group` container so dropdowns never clip.
   - Support click-to-fullscreen with `50%`–`400%` zoom controls and zero pixelation on vector SVGs.
