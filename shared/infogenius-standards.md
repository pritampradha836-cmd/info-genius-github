# InfoGenius Vision — Shared Pack Standards

This shared reference applies to every skill in the **InfoGenius Vision** Agensi.io Skill Pack.

## 1. Free-Tier Gemini Integration Rules

- **Model:** Standardize on `gemini-4-hydrogen` (free-tier compatible via `@google/genai >= 2.29.1`).
- **Server-Only Execution:** All `@google/genai` SDK calls live exclusively in `server/geminiIntegration.ts` and are exposed through Express endpoints in `server.ts`. Client modules in `services/`, `components/`, and `utils/` must never import `@google/genai` or access `GEMINI_API_KEY`.
- **Key Management:** Read `process.env.GEMINI_API_KEY` on the server only. Never render UI inputs, modals, or prompts asking users to enter or paste API keys.
- **Client Telemetry Header:** Initialize `GoogleGenAI` with `httpOptions: { headers: { "User-Agent": "aistudio-build" } }`.
- **Error Transparency:** Propagate upstream `400`, `403`, `429`, and `5xx` errors with clear human-readable messages via `GeminiIntegrationError`. Never substitute mock or fabricated outputs on API failure.

## 2. Shared Data Contract (`types.ts`)

- **`ComplexityLevel`:** `'Elementary' | 'High School' | 'College' | 'Expert'`
- **`VisualStyle`:** `'Default' | 'Minimalist' | 'Realistic' | 'Cartoon' | 'Vintage' | 'Futuristic' | '3D Render' | 'Sketch'`
- **`Language`:** `'English' | 'Spanish' | 'French' | 'German' | 'Mandarin' | 'Japanese' | 'Hindi' | 'Arabic' | 'Portuguese' | 'Russian'`
- **`GeneratedImage`:** Carries `id`, `data` (`data:image/svg+xml;base64,...` or raster data URL), `prompt`, `topic`, `timestamp`, `level`, `style`, `language`, `summary`, `facts`, and `searchResults` so edits and archive restores keep full context.

## 3. UI & Design Tokens

- **Typography:**
  - Display headings: `Space Grotesk` (`.font-display`)
  - Editorial / vintage serif: `Cinzel` (`.font-serif-display`)
  - Body & controls: `Inter`
- **Palette:**
  - Light canvas: `slate-50` surfaces with `white/85` glassmorphic cards and `slate-200` hairlines.
  - Dark canvas: `slate-950` / `indigo-900` radial glow with `slate-900/75` glassmorphic cards and `white/10` borders.
  - Primary accents: Cyan (`cyan-500` / `cyan-600`) paired with indigo (`indigo-600`) and amber (`amber-400`) highlights.
- **Styling:** Tailwind CSS utility classes only; avoid separate custom CSS stylesheets and avoid `window.alert` or `window.open`.

## 4. Verification Checklist

Before finalizing any modification governed by these skills:
1. Run TypeScript type checking (`npx tsc --noEmit`) with zero errors.
2. Run production build (`npm run build`) verifying both the Vite client bundle and the bundled Express server (`dist/server.cjs`).
3. Confirm no `<script>`, `<foreignObject>`, inline `on*` handlers, or `javascript:` URLs can survive SVG sanitization.
