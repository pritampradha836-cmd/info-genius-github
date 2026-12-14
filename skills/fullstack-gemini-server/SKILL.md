---
name: fullstack-gemini-server
description: Maintain the Express + Vite full-stack server architecture, dedicated free-tier server-side Gemini client (gemini-4-hydrogen), exponential backoff retry logic, structured HTTP error propagation, and clean browser fetch client for InfoGenius Vision. Use when modifying server.ts, server/geminiIntegration.ts, services/geminiService.ts, or deployment scripts.
license: Apache-2.0
compatibility: Requires Node.js 18+, Express 4+, Vite 6+, tsx, esbuild, and @google/genai >= 2.29.1.
metadata:
  author: infogenius-team
  version: "1.0.0"
  package: infogenius-vision
  category: backend-architecture
---

# Full-Stack Gemini Server Skill

Follow the shared standards in `../../shared/infogenius-standards.md`.

## When to Use This Skill

Activate this skill when:
- Editing Express routes or middleware in `server.ts`.
- Updating Gemini client initialization, retry handling, or error mapping in `server/geminiIntegration.ts`.
- Updating frontend API calls in `services/geminiService.ts` or build/start scripts in `package.json`.

## Procedure

1. **Server-Side Gemini Client (`server/geminiIntegration.ts`):**
   - Read `process.env.GEMINI_API_KEY?.trim()`; throw `GeminiIntegrationError(..., 503)` if unset.
   - Cache the `GoogleGenAI` instance per active key and always pass:
     ```ts
     httpOptions: { headers: { "User-Agent": "aistudio-build" } }
     ```
   - Use `gemini-4-hydrogen` so the entire application runs on Gemini's free tier without requiring billing modals.
   - Wrap upstream calls in `withRetry` (retrying `429` and `5xx` with backoff) and normalize upstream errors into HTTP `403`, `429`, `502`, or `500` via `mapUpstreamError`.

2. **Express REST API (`server.ts`):**
   - Run on port `Number(process.env.PORT) || 3000` bound to `0.0.0.0` with `app.set("trust proxy", 2)` and `express.json({ limit: "25mb" })`.
   - Expose four focused endpoints:
     - `GET /api/health` — liveness check returning `{ status: "ok" }`.
     - `POST /api/infographic/research` — validates `topic`, invokes `researchTopic`.
     - `POST /api/infographic/generate` — validates `imagePrompt`, invokes `generateInfographicVisual`.
     - `POST /api/infographic/edit` — validates `currentImageData` and `editInstruction`, invokes `editInfographicVisual`.
   - Mount `vite.middlewares` (`middlewareMode: true`, `appType: "spa"`) when `NODE_ENV !== "production"`, and serve `dist/` static assets with SPA fallback in production (blocking direct access to `/server.cjs` and `/server.cjs.map`).

3. **Thin Browser Client (`services/geminiService.ts`):**
   - Communicate exclusively with `/api/infographic/*` via `fetch`.
   - Never import `@google/genai`, never pass API keys from the browser, and never reintroduce legacy client proxy shims or `window.aistudio` key-picker modals.

4. **Build & Runtime Verification:**
   - Dev command: `npm run dev` (`tsx server.ts`).
   - Production build: `npm run build` (`vite build` + `esbuild server.ts --bundle --platform=node --format=cjs --packages=external --sourcemap --outfile=dist/server.cjs`).
   - Production start: `npm start` (`node dist/server.cjs`).
   - Ensure `metadata.json` preserves `"majorCapabilities": ["MAJOR_CAPABILITY_SERVER_SIDE_GEMINI_API"]`.
