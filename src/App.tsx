import { useEffect, useLayoutEffect, useMemo, useRef, useState, type FormEvent } from "react";
import {
  ArrowRight,
  CheckCircle,
  ClipboardCheck,
  Download,
  FilePlus2,
  FileText,
  Home,
  Info,
  LayoutTemplate,
  Lightbulb,
  Loader2,
  Minus,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Upload,
  Wand2,
  X,
} from "lucide-react";
import { CVForm } from "./components/CVForm";
import { CVPreview } from "./components/CVPreview";
import { initialCVData, type CVData } from "./types";
import { hasCvContent, normalizeCVData, stripMarkdownLite } from "./lib/textCleanup";
import { cvTemplates, getTemplate, type CvTemplate, type CvTemplateId } from "./lib/templates";

const STORAGE_KEY = "curriculai-cv-v1";
const TEMPLATE_KEY = "curriculai-template-v1";

type Notice = {
  type: "success" | "error" | "info";
  text: string;
};

type AppView = "home" | "editor";
type MobileView = "form" | "preview";

function loadSavedCv(): CVData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialCVData;
    return normalizeCVData(JSON.parse(raw), { preserveEmptyEntries: true });
  } catch {
    return initialCVData;
  }
}

function loadSavedTemplate(): CvTemplateId {
  try {
    return getTemplate(window.localStorage.getItem(TEMPLATE_KEY)).id;
  } catch {
    return getTemplate(null).id;
  }
}

function normalizeSearch(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();
}

function sanitizeFilename(name: string): string {
  const cleaned = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "");
  return cleaned || "CV";
}

function pdfText(text: string): string {
  return stripMarkdownLite(text).replace(/\s+/g, " ").trim();
}

function pdfLines(text: string): string[] {
  return stripMarkdownLite(text)
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(?:[-*•]|\d+[.)])\s*/, "").trim())
    .filter(Boolean);
}

function dateRange(startDate: string, endDate: string): string {
  const start = startDate.trim();
  const end = endDate.trim();
  if (start && end) return `${start} — ${end}`;
  if (start) return `${start} — Présent`;
  return end;
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace("#", "");
  const value = Number.parseInt(clean, 16);
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

async function exportTextPdf(data: CVData, template: CvTemplate) {
  const { jsPDF } = await import("jspdf");
  const name = pdfText(data.personalInfo.fullName) || "CV";
  const jobTitle = pdfText(data.personalInfo.jobTitle);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  const primary = hexToRgb(template.primary);
  const secondary = hexToRgb(template.secondary);
  const accent = hexToRgb(template.accent);
  const minimal = template.layout === "minimal";
  let y = minimal ? 50 : 46;

  pdf.setProperties({
    title: `CV ${name}`,
    author: name,
    subject: "Curriculum vitae",
    creator: "CurriculAI",
  });

  const ensureSpace = (needed: number) => {
    if (y + needed > 282) {
      pdf.addPage();
      y = 20;
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8);
      pdf.setTextColor(100, 116, 139);
      pdf.text(`CV — ${name}`, margin, 12);
      pdf.setDrawColor(...accent);
      pdf.setLineWidth(0.35);
      pdf.line(margin, 14, pageWidth - margin, 14);
    }
  };

  const addParagraph = (
    text: string,
    size = 10,
    lineHeight = 5.2,
    color: [number, number, number] = [51, 65, 85],
  ) => {
    const clean = pdfText(text);
    if (!clean) return;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(size);
    pdf.setTextColor(...color);
    const lines = pdf.splitTextToSize(clean, contentWidth) as string[];
    lines.forEach((line) => {
      ensureSpace(lineHeight);
      pdf.text(line, margin, y);
      y += lineHeight;
    });
  };

  const addBullet = (text: string) => {
    const clean = pdfText(text);
    if (!clean) return;
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(9.8);
    pdf.setTextColor(51, 65, 85);
    const lines = pdf.splitTextToSize(clean, contentWidth - 7) as string[];
    lines.forEach((line, index) => {
      ensureSpace(5);
      if (index === 0) {
        pdf.setTextColor(...accent);
        pdf.text("•", margin + 1, y);
        pdf.setTextColor(51, 65, 85);
      }
      pdf.text(line, margin + 6, y);
      y += 5;
    });
  };

  const addSection = (title: string) => {
    ensureSpace(13);
    y += 3;
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(11);
    pdf.setTextColor(...primary);
    pdf.text(title.toUpperCase(), margin, y);
    y += 2.5;
    pdf.setDrawColor(...accent);
    pdf.setLineWidth(0.35);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  const contact = [data.personalInfo.email, data.personalInfo.phone, data.personalInfo.location, data.personalInfo.website]
    .map(pdfText)
    .filter(Boolean)
    .join("  •  ");

  if (minimal) {
    pdf.setFillColor(...primary);
    pdf.roundedRect(margin, 14, 26, 1.6, 0.8, 0.8, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(32, 35, 52);
    pdf.text(name, margin, 27);
    if (jobTitle) {
      pdf.setFontSize(9.5);
      pdf.setTextColor(...accent);
      pdf.text(jobTitle.toUpperCase(), margin, 34);
    }
    if (contact) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(100, 116, 139);
      pdf.text(pdf.splitTextToSize(contact, contentWidth) as string[], margin, 41);
    }
  } else {
    pdf.setFillColor(...primary);
    pdf.rect(0, 0, pageWidth, 36, "F");
    pdf.setFillColor(...secondary);
    pdf.rect(0, 34.2, pageWidth, 1.8, "F");
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(22);
    pdf.setTextColor(255, 255, 255);
    pdf.text(name, margin, 16);
    if (jobTitle) {
      pdf.setFontSize(9.5);
      pdf.setTextColor(255, 255, 255);
      pdf.text(jobTitle.toUpperCase(), margin, 23);
    }
    if (contact) {
      pdf.setFont("helvetica", "normal");
      pdf.setFontSize(8.5);
      pdf.setTextColor(245, 245, 244);
      pdf.text((pdf.splitTextToSize(contact, contentWidth) as string[]).slice(0, 2), margin, 30);
    }
  }

  if (pdfText(data.personalInfo.summary)) {
    addSection("Profil");
    addParagraph(data.personalInfo.summary, 10.2, 5.4);
  }

  const experiences = data.experiences.filter(
    (exp) => exp.position.trim() || exp.company.trim() || exp.description.trim() || exp.startDate.trim() || exp.endDate.trim(),
  );
  if (experiences.length > 0) {
    addSection("Expériences");
    experiences.forEach((exp) => {
      ensureSpace(16);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(11.2);
      pdf.setTextColor(32, 35, 52);
      pdf.text(pdfText(exp.position) || "Expérience", margin, y);
      y += 5;
      const meta = [pdfText(exp.company), dateRange(exp.startDate, exp.endDate)].filter(Boolean).join("  •  ");
      if (meta) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9.3);
        pdf.setTextColor(100, 116, 139);
        pdf.text(meta, margin, y);
        y += 5.5;
      }
      const lines = pdfLines(exp.description);
      if (lines.length > 1) lines.forEach(addBullet);
      else if (lines.length === 1) addParagraph(lines[0], 9.8, 5.1);
      y += 3;
    });
  }

  const education = data.education.filter(
    (edu) => edu.degree.trim() || edu.school.trim() || edu.startDate.trim() || edu.endDate.trim(),
  );
  if (education.length > 0) {
    addSection("Formation");
    education.forEach((edu) => {
      ensureSpace(12);
      pdf.setFont("helvetica", "bold");
      pdf.setFontSize(10.5);
      pdf.setTextColor(32, 35, 52);
      pdf.text(pdfText(edu.degree) || "Formation", margin, y);
      y += 5;
      const meta = [pdfText(edu.school), dateRange(edu.startDate, edu.endDate)].filter(Boolean).join("  •  ");
      if (meta) addParagraph(meta, 9.3, 4.8, [100, 116, 139]);
      y += 2;
    });
  }

  if (data.skills.length > 0) {
    addSection("Compétences");
    addParagraph(data.skills.map(pdfText).filter(Boolean).join("  •  "), 9.8, 5.1);
  }
  if (data.languages.length > 0) {
    addSection("Langues");
    addParagraph(data.languages.map(pdfText).filter(Boolean).join("  •  "), 9.8, 5.1);
  }
  if (data.interests.length > 0) {
    addSection("Centres d'intérêt");
    addParagraph(data.interests.map(pdfText).filter(Boolean).join("  •  "), 9.8, 5.1);
  }

  pdf.save(`CV_${sanitizeFilename(name)}.pdf`);
}

function TemplateMini({ template }: { template: CvTemplate }) {
  const dark = template.layout === "dark";
  const minimal = template.layout === "minimal";
  return (
    <div className="h-44 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-inner">
      <div
        className="flex h-14 flex-col justify-center px-4"
        style={{ background: minimal ? "#FFFFFF" : template.gradient }}
      >
        {minimal && <div className="mb-2 h-1 w-12 rounded-full" style={{ background: template.gradient }} />}
        <div className={`h-2.5 w-24 rounded-full ${minimal ? "bg-[#202334]" : "bg-white/95"}`} />
        <div className={`mt-2 h-1.5 w-16 rounded-full ${minimal ? "bg-slate-300" : "bg-white/60"}`} />
      </div>
      <div className="flex h-[calc(100%-3.5rem)]">
        <div className="w-[34%] space-y-2 p-3" style={{ backgroundColor: template.sidebar }}>
          <div className="h-1.5 w-10 rounded-full" style={{ backgroundColor: template.accent }} />
          <div className={`h-1.5 w-full rounded-full ${dark ? "bg-white/25" : "bg-slate-300"}`} />
          <div className={`h-1.5 w-4/5 rounded-full ${dark ? "bg-white/20" : "bg-slate-200"}`} />
          <div className="flex flex-wrap gap-1 pt-1">
            <span className="h-3 w-8 rounded-full" style={{ backgroundColor: template.soft }} />
            <span className="h-3 w-10 rounded-full" style={{ backgroundColor: template.soft }} />
            <span className="h-3 w-7 rounded-full" style={{ backgroundColor: template.soft }} />
          </div>
        </div>
        <div className="flex-1 space-y-2 p-3">
          <div className="h-1.5 w-14 rounded-full" style={{ backgroundColor: template.primary }} />
          <div className="h-1.5 w-full rounded-full bg-slate-200" />
          <div className="h-1.5 w-11/12 rounded-full bg-slate-200" />
          <div className="h-1.5 w-3/4 rounded-full bg-slate-200" />
          <div className="pt-2">
            <div className="h-2 w-20 rounded-full bg-slate-700" />
            <div className="mt-2 h-1.5 w-full rounded-full bg-slate-200" />
            <div className="mt-1.5 h-1.5 w-5/6 rounded-full bg-slate-200" />
          </div>
        </div>
      </div>
    </div>
  );
}

function ResponsivePreview({ data, template }: { data: CVData; template: CvTemplate }) {
  const containerRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [fitScale, setFitScale] = useState(0.45);
  const [pageHeight, setPageHeight] = useState(1123);
  const [zoom, setZoom] = useState(1);
  const baseWidth = 794;
  const scale = fitScale * zoom;

  useLayoutEffect(() => {
    const update = () => {
      const containerWidth = containerRef.current?.clientWidth || 0;
      if (containerWidth > 0) setFitScale(Math.min(1, containerWidth / baseWidth));
      const height = pageRef.current?.offsetHeight;
      if (height) setPageHeight(height);
    };
    update();
    const observer = new ResizeObserver(update);
    if (containerRef.current) observer.observe(containerRef.current);
    if (pageRef.current) observer.observe(pageRef.current);
    window.addEventListener("resize", update);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", update);
    };
  }, [data, template]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-slate-600">
          {zoom === 1 ? "Page ajustée à l'écran" : "Zoome et fais défiler pour lire les détails"}
        </p>
        <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm">
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-full px-3 py-1.5 text-[11px] font-bold text-slate-600 transition hover:bg-[#F4F2FF] hover:text-[#202334]"
          >
            Ajuster
          </button>
          <button
            type="button"
            aria-label="Réduire l'aperçu"
            onClick={() => setZoom((value) => Math.max(1, Number((value - 0.4).toFixed(1))))}
            disabled={zoom <= 1}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-[#F4F2FF] disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-11 text-center text-[11px] font-bold text-slate-600">{Math.round(zoom * 100)} %</span>
          <button
            type="button"
            aria-label="Agrandir l'aperçu"
            onClick={() => setZoom((value) => Math.min(2.6, Number((value + 0.4).toFixed(1))))}
            disabled={zoom >= 2.6}
            className="flex h-8 w-8 items-center justify-center rounded-full text-slate-600 transition hover:bg-[#F4F2FF] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="max-h-[72vh] overflow-auto rounded-[24px] bg-[#EEF0F7] p-2 sm:p-3">
        <div className="mx-auto" style={{ width: baseWidth * scale, height: pageHeight * scale }}>
          <div ref={pageRef} style={{ width: baseWidth, transform: `scale(${scale})`, transformOrigin: "top left" }}>
            <CVPreview data={data} template={template} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [initialData] = useState<CVData>(loadSavedCv);
  const [cvData, setCvData] = useState<CVData>(initialData);
  const [templateId, setTemplateId] = useState<CvTemplateId>(loadSavedTemplate);
  const [view, setView] = useState<AppView>("home");
  const [mobileView, setMobileView] = useState<MobileView>("form");
  const [query, setQuery] = useState("");
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [notice, setNotice] = useState<Notice | null>(() =>
    hasCvContent(initialData)
      ? { type: "info", text: "Brouillon restauré depuis cet appareil. Tu peux continuer où tu étais rendu." }
      : null,
  );

  const template = getTemplate(templateId);
  const hasDraft = hasCvContent(cvData);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cvData));
      setSavedAt(new Date().toLocaleTimeString("fr-CA", { hour: "2-digit", minute: "2-digit" }));
    } catch {
      setSavedAt(null);
    }
  }, [cvData]);

  useEffect(() => {
    try {
      window.localStorage.setItem(TEMPLATE_KEY, templateId);
    } catch {
      // Le choix de modèle reste actif pour la session même si le stockage échoue.
    }
  }, [templateId]);

  const checklist = useMemo(() => {
    const p = cvData.personalInfo;
    const items = [
      { label: "Nom et poste visé", done: Boolean(p.fullName.trim() && p.jobTitle.trim()), hint: "Ajoute ton nom et l'emploi que tu vises." },
      { label: "Coordonnées", done: Boolean(p.email.trim() || p.phone.trim()), hint: "Ajoute un courriel ou un téléphone joignable." },
      { label: "Résumé relu", done: p.summary.trim().length >= 40, hint: "Écris 2 ou 3 phrases avec tes vrais faits." },
      {
        label: "Expérience ou formation",
        done: cvData.experiences.length > 0 || cvData.education.length > 0,
        hint: "Ajoute un emploi, un bénévolat, un projet ou ton école.",
      },
      { label: "Compétences", done: cvData.skills.length >= 2, hint: "Ajoute au moins deux compétences que tu peux expliquer." },
      {
        label: "Prêt pour PDF",
        done: Boolean(
          p.fullName.trim() &&
            p.jobTitle.trim() &&
            (p.email.trim() || p.phone.trim()) &&
            (cvData.experiences.length > 0 || cvData.education.length > 0),
        ),
        hint: "Il faut au moins nom, poste, contact et une expérience ou une formation.",
      },
    ];
    const done = items.filter((item) => item.done).length;
    return { items, done, total: items.length, percent: Math.round((done / items.length) * 100) };
  }, [cvData, hasDraft]);

  const filteredTemplates = useMemo(() => {
    const q = normalizeSearch(query);
    if (!q) return cvTemplates;
    return cvTemplates.filter((item) =>
      normalizeSearch(`${item.name} ${item.description} ${item.keywords}`).includes(q),
    );
  }, [query]);

  const scrollToId = (id: string) => {
    setView("home");
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 70);
  };

  const openEditor = (nextMobileView: MobileView = "form", message?: Notice) => {
    setView("editor");
    setMobileView(nextMobileView);
    if (message) setNotice(message);
    window.setTimeout(() => window.scrollTo({ top: 0, behavior: "smooth" }), 30);
  };

  const openNotes = () => {
    openEditor("form");
    window.setTimeout(() => {
      document.getElementById("notes-ia")?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("magic-prompt")?.focus();
    }, 120);
  };

  const openImport = () => {
    openEditor("form", {
      type: "info",
      text: "Choisis une image de CV nette. Après l'import, relis les noms et les dates avant d'envoyer quoi que ce soit.",
    });
    window.setTimeout(() => {
      document.getElementById("notes-ia")?.scrollIntoView({ behavior: "smooth", block: "start" });
      document.getElementById("cv-image-input")?.click();
    }, 140);
  };

  const selectTemplate = (nextTemplate: CvTemplate) => {
    setTemplateId(nextTemplate.id);
    openEditor("preview", {
      type: "success",
      text: `Modèle « ${nextTemplate.name} » appliqué. Ton contenu n'a pas changé, seulement la présentation et le PDF.`,
    });
  };

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    const first = filteredTemplates[0];
    if (first) {
      selectTemplate(first);
      return;
    }
    setNotice({ type: "info", text: "Aucun modèle ne correspond à cette recherche. Essaie « ATS », « violet », « tech » ou « étudiant »." });
  };

  const handleExportPdf = async () => {
    if (!cvData.personalInfo.fullName.trim()) {
      openEditor("form", { type: "error", text: "Ajoute ton nom complet avant de télécharger le PDF." });
      return;
    }
    if (!hasDraft) {
      openEditor("form", { type: "error", text: "Ton CV est encore vide. Ajoute au moins une expérience, une formation ou des compétences." });
      return;
    }

    setIsExportingPdf(true);
    setNotice(null);
    try {
      await exportTextPdf(cvData, template);
      setNotice({
        type: "success",
        text: "PDF téléchargé. Ouvre-le une fois avant de l'envoyer : vérifie les dates, les coordonnées et les phrases que l'IA a formulées.",
      });
    } catch (error) {
      console.error("PDF Export Error:", error);
      setNotice({ type: "error", text: "Le PDF n'a pas pu être créé. Réessaie, ou copie ton texte avant de recommencer." });
    } finally {
      setIsExportingPdf(false);
    }
  };

  const handleReset = () => {
    if (!hasDraft) return;
    if (!window.confirm("Effacer le brouillon actuel et recommencer à zéro ? Le modèle choisi restera le même.")) return;
    setCvData(initialCVData);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Le formulaire est déjà vidé; le stockage local n'est pas critique ici.
    }
    setNotice({ type: "success", text: "Brouillon effacé. Tu peux recommencer avec tes vraies informations." });
  };

  const actions = [
    {
      title: "Créer un CV",
      description: "Commence proprement, section par section, avec aperçu en direct.",
      icon: FilePlus2,
      color: "#7655E9",
      soft: "#F1ECFF",
      keywords: "creer nouveau cv formulaire commencer",
      onClick: () => openEditor("form"),
    },
    {
      title: "Partir de tes notes",
      description: "Colle tes faits réels. L'IA les range sans inventer ton parcours.",
      icon: Wand2,
      color: "#4389E8",
      soft: "#EEF4FF",
      keywords: "ia notes prompt generer brouillon",
      onClick: openNotes,
    },
    {
      title: "Importer un CV",
      description: "Lis une image de ton ancien CV, puis corrige les détails à la main.",
      icon: Upload,
      color: "#E65ABF",
      soft: "#FFF0FA",
      keywords: "importer image scan photo ancien cv",
      onClick: openImport,
    },
    {
      title: "Vérifier avant envoi",
      description: "Contrôle les manques évidents avant de télécharger ton PDF.",
      icon: ClipboardCheck,
      color: "#50B99A",
      soft: "#E9F8F2",
      keywords: "verifier score controle pdf envoyer complet",
      onClick: () => openEditor("preview"),
    },
  ];

  const filteredActions = actions.filter((action) => {
    const q = normalizeSearch(query);
    if (!q) return true;
    return normalizeSearch(`${action.title} ${action.description} ${action.keywords}`).includes(q);
  });

  const navButtonClass = (active: boolean) =>
    `rounded-full px-4 py-2 text-sm font-semibold transition ${
      active ? "bg-[#F1ECFF] text-[#5B3FD4]" : "text-slate-600 hover:bg-[#F7F8FC] hover:text-[#202334]"
    }`;

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F7F8FC] font-sans text-[#202334]">
      <nav className="sticky top-0 z-50 border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <button type="button" onClick={() => setView("home")} className="flex min-w-0 items-center gap-3 text-left">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#7655E9] via-[#4389E8] to-[#E65ABF] shadow-[0_12px_28px_rgba(118,85,233,0.28)]">
              <Sparkles className="h-5 w-5 text-white" />
            </span>
            <span className="min-w-0">
              <span className="block truncate text-lg font-extrabold leading-none tracking-tight">CurriculAI</span>
              <span className="mt-1 hidden text-xs font-medium text-slate-500 sm:block">Un CV honnête, prêt à envoyer</span>
            </span>
          </button>

          <div className="hidden items-center gap-1 rounded-full border border-slate-200 bg-white p-1 shadow-sm lg:flex">
            <button type="button" onClick={() => setView("home")} className={navButtonClass(view === "home")}>Accueil</button>
            <button type="button" onClick={() => scrollToId("modeles")} className={navButtonClass(false)}>Modèles</button>
            <button type="button" onClick={() => openEditor("form")} className={navButtonClass(view === "editor")}>Mon CV</button>
            <button type="button" onClick={() => scrollToId("conseils")} className={navButtonClass(false)}>Conseils</button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-full bg-[#E9F8F2] px-3 py-1.5 text-xs font-bold text-[#176B52] md:inline-flex">
              <ShieldCheck className="h-4 w-4" />
              {savedAt ? `Enregistré ${savedAt}` : "Brouillon local"}
            </span>
            <button
              type="button"
              onClick={() => openEditor("form")}
              className="rounded-full bg-gradient-to-r from-[#7655E9] to-[#4389E8] px-4 py-2.5 text-sm font-bold text-white shadow-[0_12px_28px_rgba(118,85,233,0.26)] transition hover:brightness-110 active:scale-95"
            >
              {hasDraft ? "Continuer" : "Créer"}
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-28 pt-5 md:px-6 lg:pb-10">
        {notice && (
          <div
            className={`mb-5 flex animate-fade-up gap-3 rounded-[24px] border p-4 text-sm leading-relaxed shadow-sm ${
              notice.type === "success"
                ? "border-[#BFEAD9] bg-[#EAFBF3] text-[#176B52]"
                : notice.type === "error"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-[#E7E1FF] bg-[#F4F2FF] text-[#4B3A8F]"
            }`}
            role="status"
          >
            {notice.type === "success" ? <CheckCircle className="mt-0.5 h-5 w-5 shrink-0" /> : <Info className="mt-0.5 h-5 w-5 shrink-0" />}
            <p className="flex-1">{notice.text}</p>
            <button type="button" aria-label="Fermer le message" onClick={() => setNotice(null)} className="shrink-0 rounded-full p-1 transition hover:bg-white/60">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {view === "home" ? (
          <div className="space-y-6">
            <section className="animate-fade-up overflow-hidden rounded-[32px] border border-slate-200/80 bg-white px-5 py-9 text-center shadow-[0_24px_60px_rgba(32,35,52,0.08)] md:px-10 md:py-12">
              <div className="mx-auto mb-5 inline-flex items-center gap-2 rounded-full bg-[#F1ECFF] px-3 py-1.5 text-xs font-bold text-[#5B3FD4]">
                <Sparkles className="h-4 w-4" />
                Sans compte · Brouillon sur ton appareil
              </div>
              <h1 className="mx-auto max-w-3xl text-3xl font-extrabold leading-tight tracking-tight md:text-5xl">
                Bienvenue sur <span className="bg-gradient-to-r from-[#7655E9] via-[#4389E8] to-[#E65ABF] bg-clip-text text-transparent">CurriculAI</span>
              </h1>
              <p className="mx-auto mt-4 max-w-2xl text-sm leading-relaxed text-slate-600 md:text-base">
                Crée un CV clair qui met tes vraies compétences en valeur. L'IA aide à formuler,
                mais elle ne fabrique pas ton parcours.
              </p>

              <form onSubmit={handleSearchSubmit} className="mx-auto mt-7 flex max-w-2xl items-center gap-2 rounded-full border border-slate-200 bg-[#F7F8FC] p-2 shadow-inner">
                <Search className="ml-2 h-5 w-5 shrink-0 text-slate-400" />
                <input
                  value={query}
                  onChange={(event) => setQuery(event.target.value)}
                  className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm text-[#202334] outline-none placeholder:text-slate-400"
                  placeholder="Rechercher un modèle..."
                  aria-label="Rechercher un modèle de CV"
                />
                {query && (
                  <button type="button" aria-label="Effacer la recherche" onClick={() => setQuery("")} className="rounded-full p-2 text-slate-400 transition hover:bg-white hover:text-slate-700">
                    <X className="h-4 w-4" />
                  </button>
                )}
                <button type="submit" className="shrink-0 rounded-full bg-gradient-to-r from-[#7655E9] to-[#4389E8] px-4 py-2.5 text-sm font-bold text-white shadow-sm transition hover:brightness-110">
                  Chercher
                </button>
              </form>

              <div className="mt-4 flex flex-wrap justify-center gap-2">
                {["ATS", "Violet", "Tech", "Étudiant", "Service client"].map((chip) => (
                  <button
                    key={chip}
                    type="button"
                    onClick={() => setQuery(chip)}
                    className="rounded-full border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-600 transition hover:border-[#7655E9] hover:text-[#5B3FD4]"
                  >
                    {chip}
                  </button>
                ))}
              </div>
            </section>

            {hasDraft && (
              <section className="animate-fade-up rounded-[28px] border border-[#E4E7F5] bg-white p-5 shadow-[0_18px_45px_rgba(32,35,52,0.07)] md:p-6" style={{ animationDelay: "60ms" }}>
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#7655E9]">Ton brouillon</p>
                    <h2 className="mt-1 text-xl font-extrabold">
                      {cvData.personalInfo.fullName.trim() || "CV sans nom"} {cvData.personalInfo.jobTitle.trim() ? `— ${cvData.personalInfo.jobTitle}` : ""}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      Modèle actuel : {template.name}. Complétude : {checklist.done}/{checklist.total} éléments.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => openEditor("form")} className="rounded-full bg-[#202334] px-4 py-2.5 text-sm font-bold text-white transition hover:bg-[#7655E9]">
                      Continuer
                    </button>
                    <button type="button" onClick={handleExportPdf} disabled={isExportingPdf} className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7655E9] to-[#4389E8] px-4 py-2.5 text-sm font-bold text-white transition hover:brightness-110 disabled:opacity-50">
                      {isExportingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      PDF
                    </button>
                    <button type="button" onClick={handleReset} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:border-red-200 hover:text-red-600">
                      <RotateCcw className="h-4 w-4" />
                      Recommencer
                    </button>
                  </div>
                </div>
              </section>
            )}

            <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
              {filteredActions.map((action, index) => {
                const Icon = action.icon;
                return (
                  <button
                    key={action.title}
                    type="button"
                    onClick={action.onClick}
                    className="group animate-fade-up rounded-[28px] border border-slate-200/80 bg-white p-5 text-left shadow-[0_16px_40px_rgba(32,35,52,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_24px_55px_rgba(32,35,52,0.11)]"
                    style={{ animationDelay: `${index * 70}ms` }}
                  >
                    <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl transition group-hover:scale-105" style={{ backgroundColor: action.soft, color: action.color }}>
                      <Icon className="h-6 w-6" />
                    </span>
                    <span className="flex items-center justify-between gap-2 text-base font-extrabold">
                      {action.title}
                      <ArrowRight className="h-4 w-4 shrink-0 text-slate-300 transition group-hover:translate-x-1 group-hover:text-[#7655E9]" />
                    </span>
                    <span className="mt-2 block text-sm leading-relaxed text-slate-600">{action.description}</span>
                  </button>
                );
              })}
              {filteredActions.length === 0 && filteredTemplates.length === 0 && (
                <div className="rounded-[28px] border border-dashed border-slate-300 bg-white p-6 text-sm text-slate-600 md:col-span-2 xl:col-span-4">
                  Aucune action ne correspond à « {query} ». Efface la recherche pour tout revoir.
                </div>
              )}
            </section>

            <section id="modeles" className="scroll-mt-24 rounded-[32px] border border-slate-200/80 bg-white p-5 shadow-[0_24px_60px_rgba(32,35,52,0.07)] md:p-7">
              <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
                <div>
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#7655E9]">Modèles de CV</p>
                  <h2 className="mt-1 text-2xl font-extrabold tracking-tight">Choisis un style, garde ton contenu</h2>
                  <p className="mt-1 text-sm text-slate-600">Chaque modèle change l'aperçu et les couleurs du PDF. Tes informations restent les mêmes.</p>
                </div>
                <button type="button" onClick={() => setQuery("")} className="rounded-full border border-slate-200 px-4 py-2 text-sm font-bold text-slate-600 transition hover:border-[#7655E9] hover:text-[#5B3FD4]">
                  Tout voir
                </button>
              </div>

              {filteredTemplates.length > 0 ? (
                <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
                  {filteredTemplates.map((item, index) => {
                    const selected = item.id === template.id;
                    return (
                      <article
                        key={item.id}
                        className={`group animate-fade-up rounded-[28px] border bg-white p-4 shadow-[0_16px_40px_rgba(32,35,52,0.06)] transition duration-300 hover:-translate-y-1 hover:shadow-[0_26px_60px_rgba(32,35,52,0.12)] ${
                          selected ? "border-[#7655E9] ring-2 ring-[#E7E1FF]" : "border-slate-200"
                        }`}
                        style={{ animationDelay: `${index * 60}ms` }}
                      >
                        <TemplateMini template={item} />
                        <div className="mt-4 flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-extrabold">{item.name}</h3>
                            <p className="mt-1 text-sm leading-relaxed text-slate-600">{item.description}</p>
                          </div>
                          {selected && <span className="shrink-0 rounded-full bg-[#F1ECFF] px-2.5 py-1 text-[11px] font-bold text-[#5B3FD4]">Actuel</span>}
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3">
                          <span className="flex gap-1.5" aria-hidden="true">
                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: item.primary }} />
                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: item.secondary }} />
                            <span className="h-3 w-3 rounded-full" style={{ backgroundColor: item.accent }} />
                          </span>
                          <button
                            type="button"
                            onClick={() => selectTemplate(item)}
                            className="rounded-full bg-gradient-to-r from-[#7655E9] to-[#4389E8] px-4 py-2 text-sm font-bold text-white transition hover:brightness-110"
                          >
                            {selected ? "Ouvrir" : "Utiliser"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="rounded-[24px] border border-dashed border-slate-300 p-6 text-center">
                  <p className="font-bold">Aucun modèle trouvé pour « {query} »</p>
                  <p className="mt-1 text-sm text-slate-600">Essaie ATS, violet, vert, minimal, tech ou rose.</p>
                  <button type="button" onClick={() => setQuery("")} className="mt-4 rounded-full bg-[#202334] px-4 py-2 text-sm font-bold text-white">
                    Effacer la recherche
                  </button>
                </div>
              )}
            </section>

            <section id="conseils" className="scroll-mt-24 grid gap-4 lg:grid-cols-3">
              {[
                {
                  title: "1. Écris tes faits",
                  text: "Entreprises, dates, tâches et école : seulement ce que tu peux expliquer en entrevue.",
                  icon: FileText,
                  color: "#7655E9",
                  soft: "#F1ECFF",
                },
                {
                  title: "2. Formule avec l'IA",
                  text: "L'IA nettoie les phrases et les puces. Elle ne doit pas ajouter de diplôme, d'employeur ou de chiffre.",
                  icon: Wand2,
                  color: "#4389E8",
                  soft: "#EEF4FF",
                },
                {
                  title: "3. Relis avant d'envoyer",
                  text: "Vérifie les coordonnées, les dates et le PDF. Un CV honnête inspire plus confiance qu'un CV gonflé.",
                  icon: ClipboardCheck,
                  color: "#50B99A",
                  soft: "#E9F8F2",
                },
              ].map((tip, index) => {
                const Icon = tip.icon;
                return (
                  <article key={tip.title} className="animate-fade-up rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_16px_40px_rgba(32,35,52,0.06)]" style={{ animationDelay: `${index * 70}ms` }}>
                    <span className="mb-4 flex h-11 w-11 items-center justify-center rounded-2xl" style={{ backgroundColor: tip.soft, color: tip.color }}>
                      <Icon className="h-5 w-5" />
                    </span>
                    <h3 className="font-extrabold">{tip.title}</h3>
                    <p className="mt-2 text-sm leading-relaxed text-slate-600">{tip.text}</p>
                  </article>
                );
              })}
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="animate-fade-up rounded-[28px] border border-slate-200/80 bg-white p-4 shadow-[0_18px_45px_rgba(32,35,52,0.07)] md:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setView("home")} className="flex h-10 w-10 items-center justify-center rounded-full border border-slate-200 bg-white text-slate-600 transition hover:border-[#7655E9] hover:text-[#5B3FD4]" aria-label="Retour à l'accueil">
                    <Home className="h-5 w-5" />
                  </button>
                  <div>
                    <h1 className="text-xl font-extrabold tracking-tight">Mon CV</h1>
                    <p className="text-sm text-slate-600">Modèle : {template.name}{savedAt ? ` · Enregistré à ${savedAt}` : ""}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleReset} className="flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2.5 text-sm font-bold text-slate-600 transition hover:border-red-200 hover:text-red-600">
                    <RotateCcw className="h-4 w-4" />
                    Recommencer
                  </button>
                  <button type="button" onClick={handleExportPdf} disabled={isExportingPdf} className="flex items-center gap-2 rounded-full bg-gradient-to-r from-[#7655E9] to-[#4389E8] px-5 py-2.5 text-sm font-bold text-white shadow-[0_12px_28px_rgba(118,85,233,0.26)] transition hover:brightness-110 disabled:opacity-50">
                    {isExportingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                    Télécharger le PDF
                  </button>
                </div>
              </div>

              <div className="mt-4 flex gap-2 overflow-x-auto pb-1" aria-label="Choisir un modèle">
                {cvTemplates.map((item) => {
                  const selected = item.id === template.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setTemplateId(item.id);
                        setNotice({
                          type: "success",
                          text: `Modèle « ${item.name} » appliqué. Ton contenu n'a pas changé, seulement la présentation et le PDF.`,
                        });
                      }}
                      className={`flex shrink-0 items-center gap-2 rounded-full border px-3 py-2 text-xs font-bold transition ${
                        selected ? "border-[#7655E9] bg-[#F1ECFF] text-[#5B3FD4]" : "border-slate-200 bg-white text-slate-600 hover:border-[#7655E9]"
                      }`}
                    >
                      <span className="h-3 w-3 rounded-full" style={{ background: item.gradient }} />
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="grid grid-cols-2 gap-2 rounded-[24px] border border-slate-200 bg-white p-2 shadow-sm xl:hidden" role="tablist" aria-label="Choisir la vue mobile">
              <button
                type="button"
                role="tab"
                aria-selected={mobileView === "form"}
                onClick={() => setMobileView("form")}
                className={`rounded-2xl px-4 py-3 text-sm font-bold transition ${mobileView === "form" ? "bg-gradient-to-r from-[#7655E9] to-[#4389E8] text-white" : "bg-[#F7F8FC] text-slate-600"}`}
              >
                Formulaire
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileView === "preview"}
                onClick={() => setMobileView("preview")}
                className={`rounded-2xl px-4 py-3 text-sm font-bold transition ${mobileView === "preview" ? "bg-gradient-to-r from-[#7655E9] to-[#4389E8] text-white" : "bg-[#F7F8FC] text-slate-600"}`}
              >
                Aperçu
              </button>
            </div>

            <div className="flex flex-col gap-5 xl:flex-row">
              <section className={`${mobileView === "form" ? "block" : "hidden"} w-full rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_45px_rgba(32,35,52,0.07)] sm:p-6 md:p-8 xl:block xl:max-w-2xl xl:flex-1`}>
                <CVForm data={cvData} onChange={setCvData} />
              </section>

              <div className={`${mobileView === "preview" ? "block" : "hidden"} w-full space-y-5 xl:block xl:w-[660px]`}>
                <section className="rounded-[28px] border border-slate-200/80 bg-white p-5 shadow-[0_18px_45px_rgba(32,35,52,0.07)]">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-2 font-extrabold">
                        <ClipboardCheck className="h-5 w-5 text-[#50B99A]" />
                        Avant d'envoyer
                      </h2>
                      <p className="mt-1 text-sm text-slate-600">Complétude du brouillon, pas une note de qualité inventée.</p>
                    </div>
                    <span className="rounded-full bg-[#E9F8F2] px-3 py-1 text-sm font-extrabold text-[#176B52]">{checklist.percent} %</span>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-slate-100">
                    <div className="h-full rounded-full bg-gradient-to-r from-[#50B99A] to-[#4389E8] transition-all duration-500" style={{ width: `${checklist.percent}%` }} />
                  </div>
                  <ul className="mt-4 space-y-2.5">
                    {checklist.items.map((item) => (
                      <li key={item.label} className="flex gap-2.5 text-sm">
                        <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${item.done ? "bg-[#E9F8F2] text-[#176B52]" : "bg-[#FFF0FA] text-[#A63D86]"}`}>
                          {item.done ? <CheckCircle className="h-4 w-4" /> : <Info className="h-4 w-4" />}
                        </span>
                        <span>
                          <span className="font-bold">{item.label}</span>
                          {!item.done && <span className="block text-xs leading-relaxed text-slate-500">{item.hint}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section id="apercu" className="no-print rounded-[28px] border border-slate-200/80 bg-white p-3 shadow-[0_18px_45px_rgba(32,35,52,0.07)] sm:p-4 md:p-5">
                  <div className="mb-3 px-1">
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.14em] text-[#202334]">Aperçu</h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      Sur téléphone, la page s'ajuste à l'écran. Utilise le zoom pour lire les détails.
                    </p>
                  </div>
                  <ResponsivePreview data={cvData} template={template} />
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="hidden border-t border-slate-200 bg-white px-4 py-5 text-center lg:block">
        <p className="text-xs leading-relaxed text-slate-500">
          Conçu par <span className="font-bold text-[#5B3FD4]">Beni Madimba Yombo</span> à Montréal.
          Tes informations restent dans ton navigateur; relis toujours ton CV avant de l'envoyer.
        </p>
      </footer>

      <nav className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-4 gap-1 rounded-[24px] border border-slate-200 bg-white/95 p-1.5 shadow-[0_20px_50px_rgba(32,35,52,0.18)] backdrop-blur lg:hidden" aria-label="Navigation mobile">
        <button type="button" onClick={() => setView("home")} className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold ${view === "home" ? "bg-[#F1ECFF] text-[#5B3FD4]" : "text-slate-500"}`}>
          <Home className="h-5 w-5" />
          Accueil
        </button>
        <button type="button" onClick={() => scrollToId("modeles")} className="flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold text-slate-500">
          <LayoutTemplate className="h-5 w-5" />
          Modèles
        </button>
        <button type="button" onClick={() => openEditor("form")} className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold ${view === "editor" ? "bg-[#F1ECFF] text-[#5B3FD4]" : "text-slate-500"}`}>
          <FileText className="h-5 w-5" />
          Mon CV
        </button>
        <button type="button" onClick={handleExportPdf} disabled={isExportingPdf} className="flex flex-col items-center gap-1 rounded-2xl bg-gradient-to-r from-[#7655E9] to-[#4389E8] px-2 py-2 text-[11px] font-bold text-white disabled:opacity-50">
          {isExportingPdf ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
          PDF
        </button>
      </nav>
    </div>
  );
}
