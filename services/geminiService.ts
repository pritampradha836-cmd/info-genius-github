/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import type { ComplexityLevel, Language, ResearchResult, VisualStyle } from "../types";

async function postApi<T>(endpoint: string, payload: Record<string, unknown>): Promise<T> {
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify(payload),
  });

  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(data.error || `Request failed with status ${response.status}`);
  }
  return data as T;
}

export const researchTopicForPrompt = async (
  topic: string,
  level: ComplexityLevel,
  style: VisualStyle,
  language: Language
): Promise<ResearchResult> => {
  return postApi<ResearchResult>("/api/infographic/research", {
    topic,
    level,
    style,
    language,
  });
};

export const generateInfographicImage = async (params: {
  topic: string;
  imagePrompt: string;
  summary?: string;
  facts?: string[];
  level: ComplexityLevel;
  style: VisualStyle;
  language: Language;
}): Promise<string> => {
  const result = await postApi<{ dataUrl: string }>("/api/infographic/generate", params);
  if (!result.dataUrl) {
    throw new Error("Failed to generate infographic visual.");
  }
  return result.dataUrl;
};

export const editInfographicImage = async (
  currentImageData: string,
  editInstruction: string,
  options?: {
    level?: ComplexityLevel;
    style?: VisualStyle;
    language?: Language;
  }
): Promise<string> => {
  const result = await postApi<{ dataUrl: string }>("/api/infographic/edit", {
    currentImageData,
    editInstruction,
    level: options?.level,
    style: options?.style,
    language: options?.language,
  });
  if (!result.dataUrl) {
    throw new Error("Failed to update infographic visual.");
  }
  return result.dataUrl;
};