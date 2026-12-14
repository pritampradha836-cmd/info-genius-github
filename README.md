# InfoGenius Vision — Agensi.io Skill Pack

An **Agensi.io-compatible Agent Skill Pack** for **InfoGenius Vision**, a full-stack visual knowledge engine that researches topics with Google Search grounding, generates crisp 16:9 vector SVG infographics on Gemini's free tier, exports high-resolution PNG/SVG/PDF assets, and narrates facts aloud via browser audio APIs.

---

## Package Structure

This repository follows the [Agensi.io](https://agensi.io) multi-skill pack layout so the pack can be archived as a `.zip` and uploaded directly to Agensi.io or loaded by any Agent Skills–compatible client (Claude Code, Cursor, Gemini CLI, OpenAI Codex).

```text
.
├── README.md                                          # Pack overview & skill index
├── shared/
│   └── infogenius-standards.md                        # Shared architecture, design & free-tier rules
└── skills/
    ├── infographic-research/
    │   ├── SKILL.md                                   # Search-grounded research & fact extraction
    │   └── references/
    │       └── prompt-contract.md                     # Exact SUMMARY/FACTS/IMAGE_PROMPT format
    ├── svg-infographic-generator/
    │   ├── SKILL.md                                   # 16:9 SVG infographic creation & editing
    │   └── references/
    │       └── visual-themes.md                       # 8 visual themes & audience level specs
    ├── infographic-export/
    │   └── SKILL.md                                   # High-res PNG, native SVG & print-ready PDF
    ├── audio-narration/
    │   └── SKILL.md                                   # Browser Web Speech & Web Audio narration
    └── fullstack-gemini-server/
        └── SKILL.md                                   # Express + Vite server & free-tier Gemini client
```

---

## Included Skills

| Skill Name | Purpose | Primary Codebase Files |
| :--- | :--- | :--- |
| `infographic-research` | Grounded web research producing structured summaries, verified facts, visual briefs, and source URLs. | `server/geminiIntegration.ts`, `components/SearchResults.tsx` |
| `svg-infographic-generator` | Generates and refines publication-grade, sanitized 16:9 vector SVG infographics across 8 themes. | `server/geminiIntegration.ts`, `components/Infographic.tsx` |
| `infographic-export` | Exports generated visuals as 2× high-resolution PNG, native editable SVG, or full-bleed PDF. | `utils/exportInfographic.ts`, `components/DownloadMenu.tsx` |
| `audio-narration` | Narrates infographic summaries and facts using browser `speechSynthesis` and `AudioContext`. | `utils/speechNarration.ts`, `components/NarrationPanel.tsx` |
| `fullstack-gemini-server` | Manages server-only `@google/genai` integration on `gemini-4-hydrogen`, retries, and Express REST endpoints. | `server.ts`, `server/geminiIntegration.ts`, `services/geminiService.ts` |

---

## Quick Start

1. **Install dependencies:**
   ```bash
   npm install
   ```
2. **Configure environment:**
   Set `GEMINI_API_KEY` in `.env` (or in AI Studio **Settings > Secrets**). See `.env.example`.
3. **Run development server (port 3000):**
   ```bash
   npm run dev
   ```
4. **Build for production:**
   ```bash
   npm run build
   npm start
   ```

## Packaging for Agensi.io

To distribute the standalone skill pack on Agensi.io, zip `README.md`, `shared/`, and `skills/`:

```bash
zip -r infogenius-skill-pack.zip README.md shared skills
```

## License

Apache-2.0
