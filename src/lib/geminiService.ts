/**
 * Appels IA de CurriculAI.
 *
 * La clé Gemini reste côté serveur, dans la fonction Netlify
 * `netlify/functions/gemini.mjs`. Le navigateur envoie seulement les notes
 * de l'utilisateur et reçoit un texte déjà nettoyé avant affichage.
 */

import { initialCVData, type CVData } from "../types";
import { cleanAiText, fixNominalizedBullets, improveExperienceText, improveSummaryText, normalizeCVData } from "./textCleanup";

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


function clientFallbackDraft(prompt: string): CVData | null {
  const text = prompt.replace(/\s+/g, " ").trim();
  if (!text) return null;

  const labelPattern = /(poste visé|poste|emploi visé|objectif|expérience|experience|emploi|travail|école|ecole|formation|études|etudes|compétences|competences|habiletés|habiletes|langues|intérêts|interets)\s*[:\-]/gi;
  const segments = new Map<string, string>();
  const matches = [...text.matchAll(labelPattern)];
  matches.forEach((match, index) => {
    const start = (match.index || 0) + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1].index : text.length;
    segments.set(match[1].toLowerCase(), text.slice(start, end).trim().replace(/\.$/, ""));
  });
  const grab = (labels: string[]): string => {
    for (const label of labels) {
      const value = segments.get(label);
      if (value) return value;
    }
    return "";
  };

  const jobTitle = grab(["poste visé", "poste", "emploi visé", "objectif"]);
  const experienceText = grab(["expérience", "experience", "emploi", "travail"]);
  const educationText = grab(["école", "ecole", "formation", "études", "etudes"]);
  const skillsText = grab(["compétences", "competences", "habiletés", "habiletes"]);

  if (!jobTitle && !experienceText && !educationText) return null;

  const draft: CVData = JSON.parse(JSON.stringify(initialCVData)) as CVData;
  draft.personalInfo.jobTitle = jobTitle ? jobTitle.charAt(0).toUpperCase() + jobTitle.slice(1) : "";

  if (experienceText) {
    const parts = experienceText.split(/[,;]/).map((part) => part.trim()).filter(Boolean);
    const first = parts[0] || experienceText;
    const employerMatch = first.match(/^(.+?)\s+(?:chez|dans|pour)\s+(.+)$/i);
    const position = employerMatch ? employerMatch[1].trim() : first;
    const company = employerMatch ? employerMatch[2].trim().replace(/^(?:un|une|le|la|les)\s+/i, "") : "";
    const tasks = parts.slice(1);
    const description = tasks
      .map((task) => `• ${task.charAt(0).toUpperCase()}${task.slice(1)}`)
      .join("\n");
    draft.experiences = [
      {
        id: Math.random().toString(36).slice(2, 9),
        position: position.charAt(0).toUpperCase() + position.slice(1),
        company: company ? company.charAt(0).toUpperCase() + company.slice(1) : "",
        startDate: "",
        endDate: "",
        description,
      },
    ];
  }

  if (educationText) {
    draft.education = [
      {
        id: Math.random().toString(36).slice(2, 9),
        degree: educationText.charAt(0).toUpperCase() + educationText.slice(1),
        school: "",
        startDate: "",
        endDate: "",
      },
    ];
  }

  if (skillsText) {
    draft.skills = skillsText.split(/[,;]/).map((skill) => skill.trim()).filter(Boolean);
  }

  const summaryParts: string[] = [];
  if (draft.personalInfo.jobTitle) summaryParts.push(draft.personalInfo.jobTitle);
  if (experienceText) summaryParts.push(`expérience : ${experienceText}`);
  if (draft.skills.length) summaryParts.push(`compétences : ${draft.skills.join(", ")}`);
  draft.personalInfo.summary = summaryParts.length
    ? improveSummaryText(draft.personalInfo.jobTitle, summaryParts.join(". "))
    : "";

  return draft;
}

export async function generateFullCVFromPrompt(prompt: string): Promise<CVData | null> {
  try {
    const data = await callGemini<unknown>("fullCv", { prompt });
    if (!data.result) return clientFallbackDraft(prompt);
    const generated = normalizeCVData(data.result);
    const fallback = clientFallbackDraft(prompt);
    if (fallback) {
      generated.experiences = generated.experiences.map((exp, index) => {
        if (exp.description.trim()) return exp;
        const fallbackExp = fallback.experiences[index] || fallback.experiences[0];
        return fallbackExp?.description ? { ...exp, description: fallbackExp.description } : exp;
      });
      if (generated.experiences.length === 0 && fallback.experiences.length > 0) {
        generated.experiences = fallback.experiences;
      }
    }
    return generated;
  } catch (error) {
    console.error("Génération du CV impossible :", error);
    return clientFallbackDraft(prompt);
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
