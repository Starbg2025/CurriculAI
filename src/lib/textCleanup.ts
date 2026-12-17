/**
 * Nettoyage des textes produits par l'IA.
 *
 * Le but est simple : un CV ne doit jamais contenir les brouillons du modèle
 * (« Voici une proposition… », markdown, explications sur la réécriture).
 * On garde seulement le texte final, prêt à relire par l'utilisateur.
 */

import type { CVData, Education, Experience } from "../types";

const META_SECTION_PATTERNS = [
  /^pourquoi cette version fonctionne/i,
  /^pourquoi ça fonctionne/i,
  /^pourquoi ca fonctionne/i,
  /^explication\b/i,
  /^explications\b/i,
  /^note\s*:/i,
  /^notes\s*:/i,
  /^voici pourquoi/i,
];

const PREAMBLE_PATTERNS = [
  /^voici\b.*[:.]?\s*$/i,
  /^bien sûr[.!]?\s*$/i,
  /^bien sur[.!]?\s*$/i,
  /^avec plaisir[.!]?\s*$/i,
  /^proposition\b.*[:.]?\s*$/i,
  /^résumé proposé\s*:?\s*$/i,
  /^resume propose\s*:?\s*$/i,
  /^version améliorée\s*:?\s*$/i,
  /^version amelioree\s*:?\s*$/i,
  /^texte amélioré\s*:?\s*$/i,
  /^texte ameliore\s*:?\s*$/i,
];

export function stripMarkdownLite(text: string): string {
  return text
    .replace(/```[a-zA-Z]*\n?/g, "")
    .replace(/```/g, "")
    .replace(/^\s{0,3}#{1,6}\s+/gm, "")
    .replace(/^\s*>\s?/gm, "")
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g, "$1")
    .replace(/\*\*([^*]+)\*\*/g, "$1")
    .replace(/__([^_]+)__/g, "$1")
    .replace(/\*([^*\n]+)\*/g, "$1")
    .replace(/`([^`]+)`/g, "$1")
    .replace(/^\s*[-*_]{3,}\s*$/gm, "");
}

function removeMetaSections(text: string): string {
  const lines = text.split(/\r?\n/);
  const kept: string[] = [];

  for (const line of lines) {
    const trimmed = line.trim();
    if (META_SECTION_PATTERNS.some((pattern) => pattern.test(trimmed))) {
      break;
    }
    kept.push(line);
  }

  return kept.join("\n");
}

function removePreamble(text: string): string {
  let cleaned = text.trim();

  // Retire une première phrase du type « Voici une proposition de résumé : »
  cleaned = cleaned.replace(
    /^(voici|bien sûr|bien sur|avec plaisir)\b[^.!?\n]{0,120}[:.!]\s*/i,
    "",
  );

  const lines = cleaned.split(/\r?\n/);
  while (lines.length > 0) {
    const first = lines[0].trim();
    if (!first) {
      lines.shift();
      continue;
    }
    if (PREAMBLE_PATTERNS.some((pattern) => pattern.test(first))) {
      lines.shift();
      continue;
    }
    break;
  }

  return lines.join("\n").trim();
}

function normalizeWhitespace(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/[ \t]+/g, " ").trimEnd())
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

function capitalizeSentence(text: string): string {
  const clean = text.trim().replace(/\.$/, "");
  return clean ? clean.charAt(0).toUpperCase() + clean.slice(1) : "";
}

export function splitTaskText(text: string): string[] {
  return stripMarkdownLite(text || "")
    .split(/\s*[,;]\s*|\s+et\s+/i)
    .map((part) => part.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim().replace(/\.$/, ""))
    .filter(Boolean);
}

export function improveExperienceText(text: string): string {
  const cleaned = cleanAiText(text, "bullets");
  const bullets = cleaned
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*•\s*/, "").trim())
    .filter(Boolean);

  if (bullets.length === 1) {
    const split = splitTaskText(bullets[0]);
    if (split.length >= 3) {
      return split.map((task) => `• ${capitalizeSentence(task)}`).join("\n");
    }
  }

  return bullets.map((bullet) => `• ${capitalizeSentence(bullet)}`).join("\n");
}

export function improveSummaryText(jobTitle: string, text: string): string {
  const clean = cleanAiText(text, "paragraph");
  if (!clean) return "";
  const title = capitalizeSentence(jobTitle || "");
  if (title && /^expérience\b/i.test(clean)) {
    return `${title} avec ${clean.charAt(0).toLowerCase()}${clean.slice(1)}`;
  }
  if (title && !clean.toLocaleLowerCase("fr-CA").includes(title.toLocaleLowerCase("fr-CA"))) {
    return `${title}. ${capitalizeSentence(clean)}${/[.!?]$/.test(clean) ? "" : "."}`;
  }
  return `${capitalizeSentence(clean)}${/[.!?]$/.test(clean) ? "" : "."}`;
}

export function cleanAiText(text: string, mode: "paragraph" | "bullets" = "paragraph"): string {
  const cleaned = normalizeWhitespace(removePreamble(removeMetaSections(stripMarkdownLite(text || ""))));

  if (mode === "paragraph") {
    return cleaned.replace(/\s*\n\s*/g, " ").replace(/\s+/g, " ").trim();
  }

  const rawParts = cleaned.includes("•")
    ? cleaned.split("•")
    : cleaned.split(/\r?\n/);

  let bullets = rawParts
    .map((part) => part.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean)
    .filter((part) => !PREAMBLE_PATTERNS.some((pattern) => pattern.test(part)));

  if (bullets.length === 1) {
    const split = splitTaskText(bullets[0]);
    if (split.length >= 3) bullets = split;
  }

  return bullets.map((bullet) => `• ${capitalizeSentence(bullet)}`).join("\n");
}

function cleanShortText(value: unknown): string {
  if (typeof value !== "string") return "";
  const cleaned = normalizeWhitespace(stripMarkdownLite(value)).replace(/\s*\n\s*/g, " ").trim();
  if (/^\[.*\]$/.test(cleaned)) return "";
  return cleaned;
}

function cleanLongText(value: unknown, mode: "paragraph" | "bullets" = "paragraph"): string {
  if (typeof value !== "string") return "";
  const cleaned = cleanAiText(value, mode);
  if (/^\[.*\]$/.test(cleaned)) return "";
  return cleaned;
}

function normalizeStringArray(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const result: string[] = [];

  for (const item of value) {
    const cleaned = cleanShortText(item);
    if (!cleaned) continue;
    const key = cleaned.toLocaleLowerCase("fr-CA");
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }

  return result;
}

function hasExperienceContent(exp: Experience): boolean {
  return Boolean(
    exp.company.trim() ||
      exp.position.trim() ||
      exp.startDate.trim() ||
      exp.endDate.trim() ||
      exp.description.trim(),
  );
}

function hasEducationContent(edu: Education): boolean {
  return Boolean(
    edu.school.trim() || edu.degree.trim() || edu.startDate.trim() || edu.endDate.trim(),
  );
}

interface NormalizeOptions {
  preserveEmptyEntries?: boolean;
}

export function normalizeCVData(input: unknown, options: NormalizeOptions = {}): CVData {
  const source = (input && typeof input === "object" ? input : {}) as Partial<CVData>;
  const personal = (source.personalInfo || {}) as Partial<CVData["personalInfo"]>;

  const phone = cleanShortText(personal.phone);
  const experiencesRaw = Array.isArray(source.experiences) ? source.experiences : [];
  const educationRaw = Array.isArray(source.education) ? source.education : [];

  const experiences: Experience[] = experiencesRaw.map((item, index) => {
    const exp = (item || {}) as Partial<Experience>;
    return {
      id: cleanShortText(exp.id) || `experience-${index + 1}`,
      company: cleanShortText(exp.company),
      position: cleanShortText(exp.position),
      startDate: cleanShortText(exp.startDate),
      endDate: cleanShortText(exp.endDate),
      description: cleanLongText(exp.description, "bullets"),
    };
  });

  const education: Education[] = educationRaw.map((item, index) => {
    const edu = (item || {}) as Partial<Education>;
    return {
      id: cleanShortText(edu.id) || `education-${index + 1}`,
      school: cleanShortText(edu.school),
      degree: cleanShortText(edu.degree),
      startDate: cleanShortText(edu.startDate),
      endDate: cleanShortText(edu.endDate),
    };
  });

  return {
    personalInfo: {
      fullName: cleanShortText(personal.fullName),
      email: cleanShortText(personal.email),
      // Numéro d'exemple souvent inventé par les modèles : on ne le garde pas.
      phone: phone === "+33 6 12 34 56 78" ? "" : phone,
      location: cleanShortText(personal.location),
      website: cleanShortText(personal.website),
      jobTitle: cleanShortText(personal.jobTitle),
      summary: cleanLongText(personal.summary, "paragraph"),
    },
    experiences: options.preserveEmptyEntries ? experiences : experiences.filter(hasExperienceContent),
    education: options.preserveEmptyEntries ? education : education.filter(hasEducationContent),
    skills: normalizeStringArray(source.skills),
    languages: normalizeStringArray(source.languages),
    interests: normalizeStringArray(source.interests),
  };
}

export function hasCvContent(data: CVData): boolean {
  const p = data.personalInfo;
  return Boolean(
    p.fullName.trim() ||
      p.email.trim() ||
      p.phone.trim() ||
      p.location.trim() ||
      p.website.trim() ||
      p.jobTitle.trim() ||
      p.summary.trim() ||
      data.experiences.some(hasExperienceContent) ||
      data.education.some(hasEducationContent) ||
      data.skills.length > 0 ||
      data.languages.length > 0 ||
      data.interests.length > 0,
  );
}

export function mergeGeneratedWithCurrent(generated: CVData, current: CVData): CVData {
  const cleanGenerated = normalizeCVData(generated);
  const cleanCurrent = normalizeCVData(current, { preserveEmptyEntries: true });

  return {
    ...cleanGenerated,
    personalInfo: {
      fullName: cleanGenerated.personalInfo.fullName || cleanCurrent.personalInfo.fullName,
      email: cleanGenerated.personalInfo.email || cleanCurrent.personalInfo.email,
      phone: cleanGenerated.personalInfo.phone || cleanCurrent.personalInfo.phone,
      location: cleanGenerated.personalInfo.location || cleanCurrent.personalInfo.location,
      website: cleanGenerated.personalInfo.website || cleanCurrent.personalInfo.website,
      jobTitle: cleanGenerated.personalInfo.jobTitle || cleanCurrent.personalInfo.jobTitle,
      summary: cleanGenerated.personalInfo.summary || cleanCurrent.personalInfo.summary,
    },
  };
}


const NOMINAL_TO_VERB: Array<[RegExp, string]> = [
  [/^encaissage des paiements/i, "Encaisser les paiements"],
  [/^encaissage/i, "Encaisser"],
  [/^accueil des clients/i, "Accueillir les clients"],
  [/^accueil/i, "Accueillir"],
  [/^enregistrement des articles/i, "Enregistrer les articles"],
  [/^enregistrement/i, "Enregistrer"],
  [/^rangement des produits/i, "Ranger les produits"],
  [/^rangement/i, "Ranger"],
  [/^préparation des commandes/i, "Préparer les commandes"],
  [/^préparation/i, "Préparer"],
  [/^gestion de la caisse/i, "Gérer la caisse"],
  [/^service aux clients/i, "Servir les clients"],
];

export function fixNominalizedBullets(text: string): string {
  return text
    .split(/\r?\n/)
    .map((line) => {
      const bullet = line.replace(/^\s*•\s*/, "").trim();
      if (!bullet) return line;
      for (const [pattern, replacement] of NOMINAL_TO_VERB) {
        if (pattern.test(bullet)) {
          return `• ${bullet.replace(pattern, replacement)}`;
        }
      }
      return line;
    })
    .join("\n");
}
