import { GoogleGenAI, Type } from "@google/genai";

const MODEL = "gemini-3-flash-preview";

const honestyRules = `
RÈGLES STRICTES :
- N'invente jamais un nom, un employeur, un diplôme, une école, une date, un chiffre, un pourcentage, un prix, une langue ou une compétence.
- Utilise seulement les faits fournis par l'utilisateur ou visibles dans les images.
- Si une information manque, laisse le champ vide. Ne mets pas de texte entre crochets.
- Ne crée pas d'expérience ou de formation si l'utilisateur ne l'a pas mentionnée.
- Les compétences doivent venir des tâches ou des mots fournis par l'utilisateur.
- Écris en français clair, simple et professionnel, comme une personne qui aide à formuler un CV honnête.
- Évite les superlatifs vides : expert, excellence, ultra-professionnel, impressionnant, stratégique, architecturé.
`;

const personalInfoProperties = {
  fullName: { type: Type.STRING },
  jobTitle: { type: Type.STRING },
  email: { type: Type.STRING },
  phone: { type: Type.STRING },
  location: { type: Type.STRING },
  website: { type: Type.STRING },
  summary: { type: Type.STRING },
};

const cvProperties = {
  personalInfo: {
    type: Type.OBJECT,
    properties: personalInfoProperties,
  },
  experiences: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        company: { type: Type.STRING },
        position: { type: Type.STRING },
        startDate: { type: Type.STRING },
        endDate: { type: Type.STRING },
        description: { type: Type.STRING },
      },
      required: ["id"],
    },
  },
  education: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        id: { type: Type.STRING },
        school: { type: Type.STRING },
        degree: { type: Type.STRING },
        startDate: { type: Type.STRING },
        endDate: { type: Type.STRING },
      },
      required: ["id"],
    },
  },
  skills: { type: Type.ARRAY, items: { type: Type.STRING } },
  languages: { type: Type.ARRAY, items: { type: Type.STRING } },
  interests: { type: Type.ARRAY, items: { type: Type.STRING } },
};

const cvSchema = {
  type: Type.OBJECT,
  properties: cvProperties,
  required: ["personalInfo", "experiences", "education", "skills", "languages", "interests"],
};

function json(statusCode, body) {
  return {
    statusCode,
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify(body),
  };
}

function parseJson(text) {
  const cleaned = String(text || "")
    .trim()
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "");
  return JSON.parse(cleaned);
}

function cleanText(text) {
  return String(text || "")
    .replace(/```[a-zA-Z]*\n?/g, "")
    .replace(/```/g, "")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .split(/\r?\n/)
    .filter((line) => !/^pourquoi cette version fonctionne/i.test(line.trim()))
    .join("\n")
    .replace(/^(voici|bien sûr|bien sur|avec plaisir)\b[^.!?\n]{0,120}[:.!]\s*/i, "")
    .trim();
}

function getAi() {
  const apiKey = process.env.GEMINI_API_KEY || "";
  if (!apiKey) return null;
  return new GoogleGenAI({ apiKey });
}

async function generateFullCv(ai, prompt) {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Tu aides une personne à mettre ses vraies informations en forme de CV, en français.

Notes fournies par l'utilisateur :
"""${prompt}"""

${honestyRules}

TÂCHE :
- Range les informations dans la structure demandée.
- Le résumé doit faire 2 ou 3 phrases courtes, seulement avec les faits fournis.
- Pour chaque expérience mentionnée, écris des puces simples commençant par •, basées sur les tâches fournies.
- Si l'utilisateur donne seulement un poste visé sans expérience, laisse experiences vide.
- Si l'utilisateur ne donne pas son nom, laisse fullName vide.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: cvSchema,
    },
  });

  return parseJson(response.text);
}

async function generateFromImages(ai, images) {
  const safeImages = Array.isArray(images) ? images.slice(0, 6) : [];
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: [
      {
        role: "user",
        parts: [
          {
            text: `Lis ces images de CV et extrais seulement les informations visibles, en français.

${honestyRules}

TÂCHE :
- Recopie fidèlement noms, postes, entreprises, écoles, dates et coordonnées visibles.
- Si un champ n'est pas visible ou illisible, laisse-le vide.
- Ne complète jamais un CV incomplet avec des informations inventées.
- Regroupe les pages d'un même CV sans dupliquer les mêmes expériences.`,
          },
          ...safeImages.map((img) => ({
            inlineData: {
              mimeType: "image/jpeg",
              data: img,
            },
          })),
        ],
      },
    ],
    config: {
      responseMimeType: "application/json",
      responseSchema: cvSchema,
    },
  });

  return parseJson(response.text);
}

async function generateSummary(ai, jobTitle, keyPoints) {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Écris un résumé de CV en français pour le poste visé : "${jobTitle}".

Faits fournis par l'utilisateur :
"""${keyPoints}"""

${honestyRules}

Retourne uniquement le résumé final : 2 ou 3 phrases, sans introduction, sans markdown, sans explication, sans « Voici ».`,
  });

  return cleanText(response.text).replace(/\s*\n\s*/g, " ").trim();
}

async function generateExperience(ai, position, company, bulletPoints) {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Transforme ces notes en description d'expérience de CV, en français.

Poste : "${position}"
Entreprise : "${company}"
Notes de l'utilisateur :
"""${bulletPoints}"""

${honestyRules}

Retourne uniquement 3 à 5 puces commençant par •. Chaque puce doit venir des notes. N'ajoute aucun chiffre si l'utilisateur n'en donne pas. Sans introduction, sans markdown, sans explication.`,
  });

  const cleaned = cleanText(response.text);
  const parts = cleaned.includes("•") ? cleaned.split("•") : cleaned.split(/\r?\n/);
  return parts
    .map((part) => part.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .map((part) => `• ${part}`)
    .join("\n");
}

async function processChat(ai, chatHistory, currentData) {
  const systemInstruction = `Tu es un assistant qui aide à modifier un CV de façon honnête.

${honestyRules}

Si l'utilisateur demande un changement au CV, renvoie le CV complet modifié dans updatedData. Sinon, updatedData doit être null.
Ne modifie pas les faits que l'utilisateur n'a pas demandés de changer.

Données actuelles du CV : ${JSON.stringify(currentData || {})}`;

  const response = await ai.models.generateContent({
    model: MODEL,
    contents: (Array.isArray(chatHistory) ? chatHistory : []).map((h) => ({
      role: h.role === "model" ? "model" : "user",
      parts: [{ text: String(h.text || "") }],
    })),
    config: {
      systemInstruction,
      responseMimeType: "application/json",
      maxOutputTokens: 2048,
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          message: { type: Type.STRING },
          updatedData: {
            type: Type.OBJECT,
            nullable: true,
            properties: cvProperties,
          },
        },
        required: ["message"],
      },
    },
  });

  const result = parseJson(response.text);
  return {
    text: cleanText(result.message || ""),
    updatedData: result.updatedData || undefined,
  };
}

async function optimizeCv(ai, data) {
  const response = await ai.models.generateContent({
    model: MODEL,
    contents: `Améliore la formulation de ce CV sans changer les faits.

${honestyRules}

CV actuel :
${JSON.stringify(data || {})}

Renvoie uniquement le JSON complet, avec la même structure. Garde les mêmes noms, employeurs, écoles, dates et chiffres. Si un champ est vide, laisse-le vide.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: cvSchema,
    },
  });

  return parseJson(response.text);
}

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Méthode non permise." });
  }

  const ai = getAi();
  if (!ai) {
    return json(500, { error: "La clé Gemini n'est pas configurée côté serveur." });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Requête invalide." });
  }

  const action = body.action;
  const payload = body.payload || {};

  try {
    switch (action) {
      case "fullCv": {
        const prompt = String(payload.prompt || "").slice(0, 6000);
        if (!prompt.trim()) return json(400, { error: "Notes manquantes." });
        return json(200, { result: await generateFullCv(ai, prompt) });
      }
      case "images": {
        return json(200, { result: await generateFromImages(ai, payload.images) });
      }
      case "summary": {
        const text = await generateSummary(
          ai,
          String(payload.jobTitle || "").slice(0, 160),
          String(payload.keyPoints || "").slice(0, 4000),
        );
        return json(200, { text });
      }
      case "experience": {
        const text = await generateExperience(
          ai,
          String(payload.position || "").slice(0, 160),
          String(payload.company || "").slice(0, 160),
          String(payload.bulletPoints || "").slice(0, 4000),
        );
        return json(200, { text });
      }
      case "chat": {
        return json(200, { result: await processChat(ai, payload.chatHistory, payload.currentData) });
      }
      case "optimize": {
        return json(200, { result: await optimizeCv(ai, payload.data) });
      }
      default:
        return json(400, { error: "Action inconnue." });
    }
  } catch (error) {
    console.error("Gemini function error:", error);
    return json(500, { error: "L'IA n'a pas répondu correctement. Réessaie dans un moment." });
  }
}
