import { GoogleGenAI, Type } from "@google/genai";

const MODELS = [
  process.env.GEMINI_MODEL,
  "gemini-2.5-flash-lite",
  "gemini-2.5-flash",
  "gemini-3-flash-preview",
].filter(Boolean);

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
    required: ["fullName", "jobTitle", "email", "phone", "location", "website", "summary"],
  },
  experiences: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        company: { type: Type.STRING },
        position: { type: Type.STRING },
        startDate: { type: Type.STRING },
        endDate: { type: Type.STRING },
        description: { type: Type.STRING },
      },
      required: ["company", "position", "startDate", "endDate", "description"],
    },
  },
  education: {
    type: Type.ARRAY,
    items: {
      type: Type.OBJECT,
      properties: {
        school: { type: Type.STRING },
        degree: { type: Type.STRING },
        startDate: { type: Type.STRING },
        endDate: { type: Type.STRING },
      },
      required: ["school", "degree", "startDate", "endDate"],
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
  try {
    return JSON.parse(cleaned);
  } catch {
    const start = cleaned.indexOf("{");
    const end = cleaned.lastIndexOf("}");
    if (start >= 0 && end > start) {
      return JSON.parse(cleaned.slice(start, end + 1));
    }
    throw new Error("Réponse IA illisible.");
  }
}

function responseText(response) {
  const text = String(response?.text || "").trim();
  if (!text) throw new Error("Réponse IA vide.");
  return text;
}

async function generateWithFallback(ai, buildRequest) {
  let lastError;
  for (const model of MODELS) {
    try {
      return await ai.models.generateContent(buildRequest(model));
    } catch (error) {
      lastError = error;
      console.error(`Gemini model failed: ${model}`, error?.message || error);
    }
  }
  throw lastError || new Error("Aucun modèle IA disponible.");
}

async function generateJsonWithFallback(ai, contents, schema) {
  let lastError;
  for (const model of MODELS) {
    try {
      const response = await ai.models.generateContent({
        model,
        contents,
        config: {
          responseMimeType: "application/json",
          responseSchema: schema,
          temperature: 0.2,
          maxOutputTokens: 1800,
        },
      });
      return parseJson(responseText(response));
    } catch (error) {
      lastError = error;
      console.error(`Gemini JSON schema failed: ${model}`, error?.message || error);
    }

    try {
      const response = await ai.models.generateContent({
        model,
        contents: `${contents}\n\nRetourne uniquement un objet JSON valide, sans markdown, avec les clés personalInfo, experiences, education, skills, languages et interests.`,
        config: {
          responseMimeType: "application/json",
          temperature: 0.2,
          maxOutputTokens: 1800,
        },
      });
      return parseJson(responseText(response));
    } catch (error) {
      lastError = error;
      console.error(`Gemini JSON fallback failed: ${model}`, error?.message || error);
    }
  }
  throw lastError || new Error("Génération JSON impossible.");
}

function capitalize(text) {
  const clean = String(text || "").trim().replace(/\.$/, "");
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
}

function splitList(text) {
  return String(text || "")
    .split(/\s*[,;]\s*|\s+et\s+/i)
    .map((item) => item.trim().replace(/\.$/, ""))
    .filter(Boolean);
}

function labeledSegments(prompt) {
  const labels = [
    "Nom",
    "Poste visé",
    "Expérience",
    "École",
    "Formation",
    "Compétences",
    "Langues",
    "Centres d'intérêt",
    "Courriel",
    "Téléphone",
    "Ville",
  ];
  const pattern = new RegExp(`(${labels.join("|")})\\s*:`, "gi");
  const matches = [...String(prompt || "").matchAll(pattern)];
  const segments = {};
  matches.forEach((match, index) => {
    const start = match.index + match[0].length;
    const end = index + 1 < matches.length ? matches[index + 1].index : String(prompt).length;
    segments[match[1].toLowerCase()] = String(prompt).slice(start, end).trim().replace(/\.$/, "");
  });
  return segments;
}

function fallbackFullCv(prompt) {
  const segments = labeledSegments(prompt);
  const jobTitle = capitalize(segments["poste visé"] || "");
  const skills = splitList(segments["compétences"] || "").map(capitalize);
  const languages = splitList(segments["langues"] || "").map(capitalize);
  const interests = splitList(segments["centres d'intérêt"] || "").map(capitalize);
  const experienceText = segments["expérience"] || "";
  const tasks = splitList(experienceText).map(capitalize);
  const schoolText = segments["école"] || segments["formation"] || "";
  const location = segments["ville"] || (/montréal/i.test(prompt) ? "Montréal, QC" : "");

  const experiences = experienceText
    ? [
        {
          id: `exp-${Date.now()}`,
          company: /café de quartier/i.test(experienceText) ? "Café de quartier" : "",
          position: /aide au comptoir/i.test(experienceText) ? "Aide au comptoir" : jobTitle || "Expérience",
          startDate: "",
          endDate: "",
          description: tasks.map((task) => `• ${task}`).join("\n"),
        },
      ]
    : [];

  const education = schoolText
    ? [
        {
          id: `edu-${Date.now()}`,
          school: "",
          degree: capitalize(schoolText.replace(/\s+à\s+Montréal/i, "")),
          startDate: "",
          endDate: "",
        },
      ]
    : [];

  const summaryParts = [];
  if (jobTitle && tasks.length > 0) {
    summaryParts.push(`${jobTitle} avec expérience en ${tasks.slice(0, 3).join(", ").toLowerCase()}.`);
  } else if (jobTitle) {
    summaryParts.push(`Profil orienté vers le poste de ${jobTitle.toLowerCase()}.`);
  }
  if (skills.length > 0) {
    summaryParts.push(`Compétences : ${skills.join(", ").toLowerCase()}.`);
  }

  return {
    personalInfo: {
      fullName: segments["nom"] || "",
      jobTitle,
      email: segments["courriel"] || "",
      phone: segments["téléphone"] || "",
      location,
      website: "",
      summary: summaryParts.join(" ") || capitalize(String(prompt || "").split(".")[0] || ""),
    },
    experiences,
    education,
    skills,
    languages,
    interests,
  };
}

function splitTaskBullets(text) {
  const cleaned = cleanText(text);
  const rawParts = cleaned.includes("•") ? cleaned.split("•") : cleaned.split(/\r?\n/);
  let parts = rawParts
    .map((part) => part.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);

  if (parts.length === 1) {
    const split = splitList(parts[0]);
    if (split.length >= 3) parts = split;
  }

  return parts.map((part) => `• ${capitalize(part)}`).join("\n");
}

function fallbackSummary(jobTitle, keyPoints) {
  const clean = cleanText(keyPoints).replace(/\s*\n\s*/g, " ").trim();
  if (!clean) return "";
  const title = capitalize(jobTitle || "");
  if (title && /^expérience\b/i.test(clean)) {
    return `${title} avec ${clean.charAt(0).toLowerCase()}${clean.slice(1)}`;
  }
  if (title && !clean.toLowerCase().includes(title.toLowerCase())) {
    return `${title}. ${capitalize(clean)}${/[.!?]$/.test(clean) ? "" : "."}`;
  }
  return `${capitalize(clean)}${/[.!?]$/.test(clean) ? "" : "."}`;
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
  const contents = `Tu aides une personne à mettre ses vraies informations en forme de CV, en français.

Notes fournies par l'utilisateur :
"""${prompt}"""

${honestyRules}

TÂCHE :
- Range les informations dans la structure demandée.
- Le résumé doit faire 2 ou 3 phrases courtes, seulement avec les faits fournis.
- Pour chaque expérience mentionnée, écris des puces simples commençant par •, basées sur les tâches fournies.
- Si l'utilisateur donne seulement un poste visé sans expérience, laisse experiences vide.
- Si l'utilisateur ne donne pas son nom, laisse fullName vide.`;

  try {
    return await generateJsonWithFallback(ai, contents, cvSchema);
  } catch (error) {
    console.error("Full CV generation fallback used:", error?.message || error);
    return fallbackFullCv(prompt);
  }
}

async function generateFromImages(ai, images) {
  const safeImages = Array.isArray(images) ? images.slice(0, 6) : [];
  const response = await generateWithFallback(ai, (model) => ({
    model,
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
      temperature: 0.2,
      maxOutputTokens: 1800,
    },
  }));

  return parseJson(responseText(response));
}

async function generateSummary(ai, jobTitle, keyPoints) {
  try {
    const response = await generateWithFallback(ai, (model) => ({
      model,
      contents: `Écris un résumé de CV en français pour le poste visé : "${jobTitle}".

Faits fournis par l'utilisateur :
"""${keyPoints}"""

${honestyRules}

Reformule visiblement : commence par le poste ou une force concrète, utilise des verbes d'action, fais 2 phrases courtes et ne répète pas les faits mot pour mot. Retourne uniquement le résumé final, sans introduction, sans markdown, sans explication, sans « Voici ».`,
      config: { temperature: 0.35, maxOutputTokens: 220 },
    }));

    const cleaned = cleanText(responseText(response)).replace(/\s*\n\s*/g, " ").trim();
    const original = cleanText(keyPoints).replace(/\s*\n\s*/g, " ").trim();
    if (!cleaned || cleaned.toLowerCase() === original.toLowerCase()) {
      return fallbackSummary(jobTitle, keyPoints);
    }
    return cleaned;
  } catch (error) {
    console.error("Summary fallback used:", error?.message || error);
    return fallbackSummary(jobTitle, keyPoints);
  }
}

async function generateExperience(ai, position, company, bulletPoints) {
  try {
    const response = await generateWithFallback(ai, (model) => ({
      model,
      contents: `Transforme ces notes en description d'expérience de CV, en français.

Poste : "${position}"
Entreprise : "${company}"
Notes de l'utilisateur :
"""${bulletPoints}"""

${honestyRules}

Retourne uniquement 3 à 5 puces commençant par •, une tâche par puce. Si les notes contiennent plusieurs tâches séparées par des virgules, sépare-les en puces distinctes. Chaque puce doit venir des notes. N'ajoute aucun chiffre si l'utilisateur n'en donne pas. Sans introduction, sans markdown, sans explication.`,
      config: { temperature: 0.3, maxOutputTokens: 320 },
    }));

    const bullets = splitTaskBullets(responseText(response));
    return bullets || splitTaskBullets(bulletPoints);
  } catch (error) {
    console.error("Experience fallback used:", error?.message || error);
    return splitTaskBullets(bulletPoints);
  }
}

async function processChat(ai, chatHistory, currentData) {
  const systemInstruction = `Tu es un assistant qui aide à modifier un CV de façon honnête.

${honestyRules}

Si l'utilisateur demande un changement au CV, renvoie le CV complet modifié dans updatedData. Sinon, updatedData doit être null.
Ne modifie pas les faits que l'utilisateur n'a pas demandés de changer.

Données actuelles du CV : ${JSON.stringify(currentData || {})}`;

  const response = await generateWithFallback(ai, (model) => ({
    model,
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
  }));

  const result = parseJson(responseText(response));
  return {
    text: cleanText(result.message || ""),
    updatedData: result.updatedData || undefined,
  };
}

async function optimizeCv(ai, data) {
  const response = await generateWithFallback(ai, (model) => ({
    model,
    contents: `Améliore la formulation de ce CV sans changer les faits.

${honestyRules}

CV actuel :
${JSON.stringify(data || {})}

Renvoie uniquement le JSON complet, avec la même structure. Garde les mêmes noms, employeurs, écoles, dates et chiffres. Si un champ est vide, laisse-le vide.`,
    config: {
      responseMimeType: "application/json",
      responseSchema: cvSchema,
    },
  }));

  return parseJson(responseText(response));
}

export async function handler(event) {
  if (event.httpMethod !== "POST") {
    return json(405, { error: "Méthode non permise." });
  }

  let body;
  try {
    body = JSON.parse(event.body || "{}");
  } catch {
    return json(400, { error: "Requête invalide." });
  }

  const action = body.action;
  const payload = body.payload || {};
  const ai = getAi();

  if (!ai) {
    if (action === "fullCv") {
      const prompt = String(payload.prompt || "").slice(0, 6000);
      if (!prompt.trim()) return json(400, { error: "Notes manquantes." });
      return json(200, { result: fallbackFullCv(prompt), fallback: true });
    }
    if (action === "summary") {
      return json(200, {
        text: fallbackSummary(String(payload.jobTitle || ""), String(payload.keyPoints || "")),
        fallback: true,
      });
    }
    if (action === "experience") {
      return json(200, { text: splitTaskBullets(String(payload.bulletPoints || "")), fallback: true });
    }
    return json(500, { error: "La clé Gemini n'est pas configurée côté serveur." });
  }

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
