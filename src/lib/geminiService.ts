/**
 * Appels IA de CurriculAI.
 *
 * La clé Gemini reste côté serveur, dans la fonction Netlify
 * `netlify/functions/gemini.mjs`. Le navigateur envoie seulement les notes
 * de l'utilisateur et reçoit un texte déjà nettoyé avant affichage.
 */

import type { CVData } from "../types";
import { cleanAiText, improveExperienceText, improveSummaryText, normalizeCVData } from "./textCleanup";

interface GeminiResponse<T> {
  result?: T;
  text?: string;
  error?: string;
}

async function callGemini<T>(action: string, payload: Record<string, unknown>): Promise<GeminiResponse<T>> {
  const response = await fetch("/.netlify/functions/gemini", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ action, payload }),
  });

  const data = (await response.json().catch(() => ({}))) as GeminiResponse<T>;
  if (!response.ok) {
    throw new Error(data.error || "L'IA n'a pas répondu correctement.");
  }
  return data;
}

export async function generateFullCVFromPrompt(prompt: string): Promise<CVData | null> {
  try {
    const data = await callGemini<unknown>("fullCv", { prompt });
    return data.result ? normalizeCVData(data.result) : null;
  } catch (error) {
    console.error("Génération du CV impossible :", error);
    return null;
  }
}

export async function generateCVFromImages(base64Images: string[]): Promise<CVData | null> {
  try {
    const data = await callGemini<unknown>("images", { images: base64Images });
    return data.result ? normalizeCVData(data.result) : null;
  } catch (error) {
    console.error("Lecture des images impossible :", error);
    return null;
  }
}

export async function processChatRequest(
  chatHistory: { role: "user" | "model"; text: string }[],
  currentData: CVData,
): Promise<{ text: string; updatedData?: CVData }> {
  try {
    const data = await callGemini<{ text: string; updatedData?: unknown }>("chat", {
      chatHistory,
      currentData,
    });
    const result = data.result;
    return {
      text: cleanAiText(result?.text || "", "paragraph"),
      updatedData: result?.updatedData ? normalizeCVData(result.updatedData) : undefined,
    };
  } catch (error) {
    console.error("Demande IA impossible :", error);
    return {
      text: "Je n'ai pas réussi à traiter cette demande. Réessaie avec une phrase plus courte, ou modifie le champ directement dans le formulaire.",
    };
  }
}

export async function generateCVSummary(jobTitle: string, keyPoints: string, currentSummary = ""): Promise<string> {
  try {
    const data = await callGemini<unknown>("summary", { jobTitle, keyPoints });
    const cleaned = cleanAiText(data.text || "", "paragraph");
    const original = cleanAiText(keyPoints, "paragraph");
    const embellishments = ["rigoureux", "rigoureuse", "première expérience", "dynamique", "motivé", "motivée", "excellent", "excellente", "passionné", "passionnée", "chevronné", "chevronnée"];
    const lowerCleaned = cleaned.toLocaleLowerCase("fr-CA");
    const lowerOriginal = original.toLocaleLowerCase("fr-CA");
    const addedEmbellishment = embellishments.some(
      (word) => lowerCleaned.includes(word) && !lowerOriginal.includes(word),
    );
    if (!cleaned || addedEmbellishment || lowerCleaned === lowerOriginal) {
      return improveSummaryText(jobTitle, currentSummary.trim() || keyPoints.split(/\n/)[0] || keyPoints);
    }
    return cleaned;
  } catch (error) {
    console.error("Résumé IA impossible :", error);
    return improveSummaryText(jobTitle, currentSummary.trim() || keyPoints.split(/\n/)[0] || keyPoints);
  }
}

export async function generateExperienceDescription(
  position: string,
  company: string,
  bulletPoints: string,
): Promise<string> {
  try {
    const data = await callGemini<unknown>("experience", { position, company, bulletPoints });
    const cleaned = cleanAiText(data.text || "", "bullets");
    return cleaned ? improveExperienceText(cleaned) : improveExperienceText(bulletPoints);
  } catch (error) {
    console.error("Description IA impossible :", error);
    return improveExperienceText(bulletPoints);
  }
}

export async function optimizeCV(data: CVData): Promise<CVData> {
  try {
    const response = await callGemini<unknown>("optimize", { data });
    return response.result ? normalizeCVData(response.result) : normalizeCVData(data, { preserveEmptyEntries: true });
  } catch (error) {
    console.error("Optimisation IA impossible :", error);
    return normalizeCVData(data, { preserveEmptyEntries: true });
  }
}
