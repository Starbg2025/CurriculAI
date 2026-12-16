export type CvTemplateId = "ats" | "creative" | "impact" | "minimal" | "tech" | "rose";

export interface CvTemplate {
  id: CvTemplateId;
  name: string;
  description: string;
  keywords: string;
  headerStyle: "filet" | "bande";
  primary: string;
  secondary: string;
  accent: string;
  soft: string;
  headerText: string;
}

export const cvTemplates: CvTemplate[] = [
  {
    id: "ats",
    name: "Clair ATS",
    description: "Une colonne, fond blanc, aucun bandeau. Le plus sûr pour les logiciels de tri.",
    keywords: "ats classique sobre emploi candidature lisible noir blanc minimal",
    headerStyle: "filet",
    primary: "#1A1A1A",
    secondary: "#1A1A1A",
    accent: "#1A1A1A",
    soft: "#F5F5F5",
    headerText: "#1A1A1A",
  },
  {
    id: "impact",
    name: "Sapin",
    description: "Vert sapin sobre, en-tête blanc avec filet. Calme et professionnel.",
    keywords: "sapin vert sobre commerce service client",
    headerStyle: "filet",
    primary: "#1F5C4A",
    secondary: "#1F5C4A",
    accent: "#1F5C4A",
    soft: "#EAF0EC",
    headerText: "#1F1B16",
  },
  {
    id: "tech",
    name: "Ardoise",
    description: "Bleu ardoise discret avec une bande d'en-tête sobre. Bien pour les profils techniques.",
    keywords: "ardoise bleu tech developpeur web informatique",
    headerStyle: "bande",
    primary: "#3E5C76",
    secondary: "#3E5C76",
    accent: "#3E5C76",
    soft: "#EDF1F5",
    headerText: "#FFFFFF",
  },
  {
    id: "rose",
    name: "Bordeaux",
    description: "Bordeaux profond, en-tête blanc avec filet. Chaleureux pour l'accueil et le service.",
    keywords: "bordeaux accueil cafe service client chaleureux",
    headerStyle: "filet",
    primary: "#7A2E3A",
    secondary: "#7A2E3A",
    accent: "#7A2E3A",
    soft: "#F7ECEE",
    headerText: "#1F1B16",
  },
  {
    id: "creative",
    name: "Terracotta",
    description: "Terracotta avec bande d'en-tête sobre. Pour les profils créatifs qui restent lisibles.",
    keywords: "terracotta creatif design moderne portfolio",
    headerStyle: "bande",
    primary: "#C4572B",
    secondary: "#C4572B",
    accent: "#C4572B",
    soft: "#FAEEE7",
    headerText: "#FFFFFF",
  },
  {
    id: "minimal",
    name: "Anthracite",
    description: "Gris anthracite, beaucoup d'air, aucun élément inutile.",
    keywords: "anthracite minimal epure simple etudiant gris",
    headerStyle: "filet",
    primary: "#333333",
    secondary: "#333333",
    accent: "#333333",
    soft: "#F2F2F2",
    headerText: "#1A1A1A",
  },
];

export const defaultTemplate: CvTemplate = cvTemplates[0];

export function getTemplate(id: string | null | undefined): CvTemplate {
  return cvTemplates.find((template) => template.id === id) || defaultTemplate;
}
