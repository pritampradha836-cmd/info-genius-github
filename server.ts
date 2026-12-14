/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import express from "express";
import path from "path";
import fs from "fs";
import { createServer as createViteServer } from "vite";
import {
  editInfographicVisual,
  GeminiIntegrationError,
  generateInfographicVisual,
  researchTopic,
} from "./server/geminiIntegration";

async function startServer() {
  const app = express();
  app.set("trust proxy", 2);
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: "25mb" }));
  app.use(express.urlencoded({ limit: "25mb", extended: true }));

  for (const dir of ["examples", "assets", "public"]) {
    const dirPath = path.join(process.cwd(), dir);
    if (fs.existsSync(dirPath)) {
      app.use(`/${dir}`, express.static(dirPath));
    }
  }

  app.get("/api/health", (_req, res) => {
    res.json({ status: "ok" });
  });

  app.post("/api/infographic/research", async (req, res) => {
    try {
      const { topic, level = "High School", style = "Default", language = "English" } = req.body || {};
      if (typeof topic !== "string" || !topic.trim()) {
        res.status(400).json({ error: "Please provide a topic to research." });
        return;
      }

      const result = await researchTopic({
        topic: topic.trim().slice(0, 300),
        level,
        style,
        language,
      });
      res.json(result);
    } catch (error) {
      const status = error instanceof GeminiIntegrationError ? error.status : 500;
      const message =
        error instanceof Error ? error.message : "Failed to research infographic topic.";
      console.error("[Server] /api/infographic/research error:", error);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/infographic/generate", async (req, res) => {
    try {
      const {
        topic,
        imagePrompt,
        summary,
        facts,
        level = "High School",
        style = "Default",
        language = "English",
      } = req.body || {};

      if (typeof imagePrompt !== "string" || !imagePrompt.trim()) {
        res.status(400).json({ error: "Missing visual generation prompt." });
        return;
      }

      const result = await generateInfographicVisual({
        topic: typeof topic === "string" && topic.trim() ? topic.trim() : "Infographic",
        imagePrompt: imagePrompt.trim(),
        summary: typeof summary === "string" ? summary : undefined,
        facts: Array.isArray(facts) ? facts.filter((f): f is string => typeof f === "string") : [],
        level,
        style,
        language,
      });
      res.json(result);
    } catch (error) {
      const status = error instanceof GeminiIntegrationError ? error.status : 500;
      const message =
        error instanceof Error ? error.message : "Failed to generate infographic visual.";
      console.error("[Server] /api/infographic/generate error:", error);
      res.status(status).json({ error: message });
    }
  });

  app.post("/api/infographic/edit", async (req, res) => {
    try {
      const { currentImageData, editInstruction, level, style, language } = req.body || {};
      if (typeof currentImageData !== "string" || !currentImageData.trim()) {
        res.status(400).json({ error: "Missing current infographic image." });
        return;
      }
      if (typeof editInstruction !== "string" || !editInstruction.trim()) {
        res.status(400).json({ error: "Please provide a refinement instruction." });
        return;
      }

      const result = await editInfographicVisual({
        currentImageData,
        editInstruction: editInstruction.trim().slice(0, 500),
        level,
        style,
        language,
      });
      res.json(result);
    } catch (error) {
      const status = error instanceof GeminiIntegrationError ? error.status : 500;
      const message =
        error instanceof Error ? error.message : "Failed to refine infographic visual.";
      console.error("[Server] /api/infographic/edit error:", error);
      res.status(status).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(["/server.cjs", "/server.cjs.map"], (_req, res) => res.status(404).end());
    app.use(express.static(distPath));
    app.use((_req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
  });
}

startServer();
