export type CvTemplateId = "ats" | "creative" | "impact" | "minimal" | "tech" | "rose";

export interface CvTemplate {
  id: CvTemplateId;
  name: string;
  description: string;
  keywords: string;
  layout: "sidebar" | "minimal" | "dark";
  primary: string;
  secondary: string;
  accent: string;
  soft: string;
  sidebar: string;
  headerText: string;
  gradient: string;
}

export const cvTemplates: CvTemplate[] = [
  {
    id: "ats",
    name: "Clair ATS",
    description: "Sobre, lisible et facile à scanner pour les candidatures en ligne.",
    keywords: "ats classique sobre emploi candidature lisible",
    layout: "sidebar",
    primary: "#202334",
    secondary: "#4389E8",
    accent: "#4389E8",
    soft: "#EEF4FF",
    sidebar: "#F7F8FC",
    headerText: "#FFFFFF",
    gradient: "linear-gradient(135deg, #202334 0%, #4389E8 100%)",
  },
  {
    id: "creative",
    name: "Créatif violet",
    description: "Un violet doux et moderne pour un CV qui se remarque sans crier.",
    keywords: "creatif violet design moderne portfolio",
    layout: "sidebar",
    primary: "#7655E9",
    secondary: "#E65ABF",
    accent: "#7655E9",
    soft: "#F1ECFF",
    sidebar: "#F7F3FF",
    headerText: "#FFFFFF",
    gradient: "linear-gradient(135deg, #7655E9 0%, #E65ABF 100%)",
  },
  {
    id: "impact",
    name: "Impact vert",
    description: "Vert frais et confiant, parfait pour service, commerce et terrain.",
    keywords: "impact vert commerce service client terrain",
    layout: "sidebar",
    primary: "#50B99A",
    secondary: "#4389E8",
    accent: "#2F9E7E",
    soft: "#E9F8F2",
    sidebar: "#F2FBF7",
    headerText: "#FFFFFF",
    gradient: "linear-gradient(135deg, #50B99A 0%, #4389E8 100%)",
  },
  {
    id: "minimal",
    name: "Minimal bleu",
    description: "Une page épurée, beaucoup d'air, aucun élément inutile.",
    keywords: "minimal bleu epure simple etudiant",
    layout: "minimal",
    primary: "#4389E8",
    secondary: "#7655E9",
    accent: "#4389E8",
    soft: "#EEF4FF",
    sidebar: "#FFFFFF",
    headerText: "#202334",
    gradient: "linear-gradient(135deg, #4389E8 0%, #7655E9 100%)",
  },
  {
    id: "tech",
    name: "Tech sombre",
    description: "Contraste fort et accents néon doux pour profils tech et projets web.",
    keywords: "tech sombre developpeur web informatique",
    layout: "dark",
    primary: "#151827",
    secondary: "#E65ABF",
    accent: "#7C6CFF",
    soft: "#ECEBFF",
    sidebar: "#202334",
    headerText: "#FFFFFF",
    gradient: "linear-gradient(135deg, #151827 0%, #7655E9 55%, #E65ABF 100%)",
  },
  {
    id: "rose",
    name: "Rose moderne",
    description: "Rose élégant et chaleureux pour accueil, beauté, café et relation client.",
    keywords: "rose moderne accueil cafe beaute client",
    layout: "sidebar",
    primary: "#E65ABF",
    secondary: "#7655E9",
    accent: "#D94FAE",
    soft: "#FFF0FA",
    sidebar: "#FFF7FC",
    headerText: "#FFFFFF",
    gradient: "linear-gradient(135deg, #E65ABF 0%, #7655E9 100%)",
  },
];

export const defaultTemplate: CvTemplate = cvTemplates[1];

export function getTemplate(id: string | null | undefined): CvTemplate {
  return cvTemplates.find((template) => template.id === id) || defaultTemplate;
}
