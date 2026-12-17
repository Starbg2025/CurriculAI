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
  const minimal = template.headerStyle === "filet";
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

const sampleCvData: CVData = {
  personalInfo: {
    fullName: "Nadia Roy",
    jobTitle: "Aide au comptoir",
    email: "nadia.roy@exemple.ca",
    phone: "514-555-0148",
    location: "Montréal, QC",
    website: "",
    summary:
      "Aide au comptoir avec expérience en service aux clients et en caisse. À l'aise pour préparer des commandes, répondre aux questions et garder le comptoir propre pendant les heures achalandées.",
  },
  experiences: [
    {
      id: "sample-exp-1",
      position: "Aide au comptoir",
      company: "Café Saint-Henri",
      startDate: "juin 2024",
      endDate: "août 2025",
      description:
        "• Accueillir les clients et prendre les commandes\n• Encaisser les paiements et remettre la monnaie\n• Préparer les boissons et les collations\n• Nettoyer les tables et le comptoir",
    },
    {
      id: "sample-exp-2",
      position: "Bénévole — accueil",
      company: "Bibliothèque du quartier",
      startDate: "sept. 2023",
      endDate: "mai 2024",
      description: "• Orienter les visiteurs\n• Ranger les livres retournés",
    },
  ],
  education: [
    {
      id: "sample-edu-1",
      school: "École secondaire de Montréal",
      degree: "Secondaire 5 en cours",
      startDate: "2021",
      endDate: "2026",
    },
  ],
  skills: ["Caisse enregistreuse", "Service bilingue", "Gestion de la file d'attente", "Préparation de commandes"],
  languages: ["Français", "Anglais fonctionnel"],
  interests: ["Lecture", "Soccer"],
};

function TemplateMini({ template }: { template: CvTemplate }) {
  const band = template.headerStyle === "bande";
  const titleColor = band ? template.headerText : "#1A1A1A";
  return (
    <div className="overflow-hidden rounded-[var(--radius)] border border-[var(--line)] bg-white text-left">
      <div className="px-4 py-3" style={{ backgroundColor: band ? template.primary : "#FFFFFF" }}>
        <p className="font-serif text-base font-semibold leading-tight" style={{ color: titleColor }}>
          Nadia Roy
        </p>
        <p className="mt-0.5 text-[10px] font-semibold" style={{ color: band ? template.headerText : "#3D3D3D" }}>
          Aide au comptoir / Service à la clientèle
        </p>
        <p className="mt-1 text-[9px]" style={{ color: titleColor }}>
          nadia.roy@exemple.ca · 514-555-0148 · Montréal (QC)
        </p>
        {!band && <div className="mt-2 border-b" style={{ borderColor: template.accent }} />}
      </div>
      <div className="space-y-2.5 px-4 py-3">
        <div>
          <p className="border-b pb-0.5 text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: template.accent, borderColor: template.accent }}>
            Profil
          </p>
          <p className="mt-1 text-[9.5px] leading-snug text-[#1A1A1A]">
            Étudiante en secondaire 5, à la recherche d'un emploi à temps partiel. Expérience au comptoir et à la caisse.
          </p>
        </div>
        <div>
          <p className="border-b pb-0.5 text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: template.accent, borderColor: template.accent }}>
            Expériences
          </p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <p className="text-[9.5px] font-bold text-[#1A1A1A]">Aide au comptoir — Café Saint-Henri</p>
            <p className="shrink-0 text-[8.5px] text-[#1A1A1A]">juin 2024 – août 2025</p>
          </div>
          <ul className="mt-0.5 space-y-0.5 text-[9px] leading-snug text-[#1A1A1A]">
            <li>• Accueillir les clients et prendre les commandes</li>
            <li>• Encaisser les paiements et gérer la caisse</li>
          </ul>
        </div>
        <div>
          <p className="border-b pb-0.5 text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: template.accent, borderColor: template.accent }}>
            Formation
          </p>
          <p className="mt-1 text-[9.5px] text-[#1A1A1A]">
            <strong className="font-bold">Secondaire 5 (en cours)</strong> — École secondaire de Montréal
          </p>
        </div>
        <div>
          <p className="border-b pb-0.5 text-[9px] font-bold uppercase tracking-[0.12em]" style={{ color: template.accent, borderColor: template.accent }}>
            Compétences
          </p>
          <p className="mt-1 text-[9px] leading-snug text-[#1A1A1A]">
            Caisse enregistreuse, service bilingue, gestion de la file d'attente, préparation de commandes.
          </p>
        </div>
      </div>
    </div>
  );
}

function SampleCvDocument() {
  const sectionTitle = "border-b border-[var(--accent)] pb-1 text-[11px] font-bold uppercase tracking-[0.14em] text-[var(--accent)]";
  const body = "text-[11px] leading-[1.5] text-[#1A1A1A]";
  const experiences = [
    {
      title: "Aide au comptoir",
      place: "Café Saint-Henri, Montréal",
      dates: "juin 2024 – août 2025",
      bullets: [
        "Accueillir les clients et prendre les commandes",
        "Encaisser les paiements et gérer la caisse",
        "Préparer les boissons et les collations",
        "Garder le comptoir propre pendant les heures de pointe",
      ],
    },
    {
      title: "Bénévole à l'accueil",
      place: "Bibliothèque du quartier, Montréal",
      dates: "sept. 2023 – mai 2024",
      bullets: [
        "Orienter les visiteurs vers les sections et les services",
        "Ranger les livres retournés",
        "Aider à préparer les activités pour enfants",
      ],
    },
    {
      title: "Caissière (emploi d'été)",
      place: "Marché du quartier, Montréal",
      dates: "juin 2023 – août 2023",
      bullets: [
        "Encaisser les paiements et remettre la monnaie",
        "Remplir les étagères et vérifier les prix affichés",
      ],
    },
  ];

  return (
    <div className="relative">
      <div className="max-h-[540px] overflow-hidden border border-[#D8D8D8] bg-white shadow-[0_2px_10px_rgba(31,27,22,0.06)] lg:max-h-none">
        <div className="aspect-[8.5/11] w-full overflow-hidden px-[7.5%] py-[5.5%]">
          <header>
            <h2 className="font-serif text-[28px] font-semibold leading-none text-[#1A1A1A]">Nadia Roy</h2>
            <p className="mt-2 text-[12px] font-semibold text-[#3D3D3D]">Aide au comptoir / Service à la clientèle</p>
            <p className="mt-1.5 text-[11px] text-[#1A1A1A]">
              nadia.roy@exemple.ca · 514-555-0148 · Montréal (QC)
            </p>
            <div className="mt-3 border-b border-[var(--accent)]" />
          </header>

          <section className="mt-3">
            <h3 className={sectionTitle}>Profil</h3>
            <p className={`${body} mt-2`}>
              Étudiante en secondaire 5, à la recherche d'un emploi à temps partiel. Expérience au comptoir
              et à la caisse, à l'aise avec les clients pendant les heures achalandées.
            </p>
          </section>

          <section className="mt-3">
            <h3 className={sectionTitle}>Expériences</h3>
            <div className="mt-2 space-y-2.5">
              {experiences.map((exp) => (
                <article key={`${exp.title}-${exp.dates}`}>
                  <div className="flex items-baseline justify-between gap-3">
                    <p className="text-[11.5px] leading-snug text-[#1A1A1A]">
                      <strong className="font-bold">{exp.title}</strong>
                      <span> — {exp.place}</span>
                    </p>
                    <p className="shrink-0 text-[10.5px] text-[#1A1A1A]">{exp.dates}</p>
                  </div>
                  <ul className="mt-1 space-y-0.5">
                    {exp.bullets.map((bullet) => (
                      <li key={bullet} className={`${body} flex gap-1.5`}>
                        <span aria-hidden="true">•</span>
                        <span>{bullet}</span>
                      </li>
                    ))}
                  </ul>
                </article>
              ))}
            </div>
          </section>

          <section className="mt-3">
            <h3 className={sectionTitle}>Formation</h3>
            <div className="mt-2 flex items-baseline justify-between gap-3">
              <p className="text-[11.5px] leading-snug text-[#1A1A1A]">
                <strong className="font-bold">Secondaire 5 (en cours)</strong>
                <span> — École secondaire de Montréal</span>
              </p>
              <p className="shrink-0 text-[10.5px] text-[#1A1A1A]">2021 – 2026</p>
            </div>
          </section>

          <section className="mt-3">
            <h3 className={sectionTitle}>Compétences</h3>
            <p className={`${body} mt-2`}>
              Caisse enregistreuse, service bilingue, gestion de la file d'attente, préparation de commandes.
            </p>
          </section>

          <section className="mt-3">
            <h3 className={sectionTitle}>Langues</h3>
            <p className={`${body} mt-2`}>Français (langue maternelle), anglais (fonctionnel).</p>
          </section>

          <section className="mt-3">
            <h3 className={sectionTitle}>Intérêts</h3>
            <p className={`${body} mt-2`}>Lecture, soccer, bénévolat.</p>
          </section>
        </div>
      </div>
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-16 lg:hidden"
        style={{ background: "linear-gradient(to bottom, rgba(250,247,242,0), var(--bg))" }}
      />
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

  const isEmpty = !hasCvContent(data);
  const previewData = isEmpty ? sampleCvData : data;

  const toggleFullscreen = async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await containerRef.current?.requestFullscreen();
      }
    } catch {
      // Le plein écran reste optionnel; l'aperçu ajusté demeure disponible.
    }
  };

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-[var(--muted)]">
          Page ajustée à la largeur de l'écran
        </p>
        <div className="flex items-center gap-1 rounded-[var(--radius)] border border-[var(--line)] bg-white p-1">
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="min-h-11 rounded-[var(--radius)] px-3 py-1.5 text-[11px] font-bold text-[var(--muted)] transition hover:bg-[var(--soft)] hover:text-[var(--ink)]"
          >
            Ajuster
          </button>
          <button
            type="button"
            aria-label="Réduire l'aperçu"
            onClick={() => setZoom((value) => Math.max(1, Number((value - 0.4).toFixed(1))))}
            disabled={zoom <= 1}
            className="flex h-11 w-11 items-center justify-center rounded-[var(--radius)] text-[var(--muted)] transition hover:bg-[var(--soft)] disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-11 text-center text-[11px] font-bold text-[var(--muted)]">{Math.round(zoom * 100)} %</span>
          <button
            type="button"
            onClick={toggleFullscreen}
            className="rounded-md px-3 py-1.5 text-[11px] font-bold text-[var(--muted)] transition hover:bg-[var(--soft)] hover:text-[var(--ink)]"
          >
            Plein écran
          </button>
          <button
            type="button"
            aria-label="Agrandir l'aperçu"
            onClick={() => setZoom((value) => Math.min(2.6, Number((value + 0.4).toFixed(1))))}
            disabled={zoom >= 2.6}
            className="flex h-11 w-11 items-center justify-center rounded-[var(--radius)] text-[var(--muted)] transition hover:bg-[var(--soft)] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className={`max-h-[72vh] rounded-[var(--radius)] bg-[var(--bg)] p-2 sm:p-3 ${zoom > 1 ? "overflow-auto" : "overflow-x-hidden overflow-y-auto"}`}>
        <div className="relative mx-auto" style={{ width: baseWidth * scale, height: pageHeight * scale }}>
          <div
            ref={pageRef}
            className={isEmpty ? "opacity-40" : undefined}
            style={{ width: baseWidth, transform: `scale(${scale})`, transformOrigin: "top left" }}
          >
            <CVPreview data={previewData} template={template} />
          </div>
          {isEmpty && (
            <span className="absolute left-3 top-3 rounded-[var(--radius)] border border-[var(--accent)] bg-white px-2.5 py-1 text-[11px] font-bold text-[var(--accent)]">
              Exemple
            </span>
          )}
        </div>
      </div>
      {isEmpty && (
        <div className="mt-3 rounded-[var(--radius)] border border-[var(--line)] bg-white p-4">
          <p className="text-sm font-bold text-[var(--ink)]">À remplir pour commencer</p>
          <ul className="mt-2 space-y-1 text-sm text-[var(--muted)]">
            <li>· Ton nom</li>
            <li>· Le poste visé</li>
            <li>· Une expérience que tu peux expliquer en entrevue</li>
          </ul>
        </div>
      )}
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
    const experienceWithTasks = cvData.experiences.some(
      (exp) => exp.position.trim() && exp.description.trim(),
    );
    const educationWithContent = cvData.education.some(
      (edu) => edu.degree.trim() || edu.school.trim(),
    );
    const items = [
      { label: "Nom et poste visé", done: Boolean(p.fullName.trim() && p.jobTitle.trim()), hint: "Ajoute ton nom et l'emploi que tu vises." },
      { label: "Coordonnées", done: Boolean(p.email.trim() || p.phone.trim()), hint: "Ajoute un courriel ou un téléphone joignable." },
      { label: "Résumé relu", done: p.summary.trim().length >= 40, hint: "Écris 2 ou 3 phrases avec tes vrais faits." },
      {
        label: "Expérience ou formation",
        done: experienceWithTasks || educationWithContent,
        hint: "Ajoute un emploi avec ses tâches, un bénévolat, un projet ou ton école.",
      },
      { label: "Compétences", done: cvData.skills.length >= 2, hint: "Ajoute au moins deux compétences que tu peux expliquer." },
      {
        label: "Prêt pour PDF",
        done: Boolean(
          p.fullName.trim() &&
            p.jobTitle.trim() &&
            (p.email.trim() || p.phone.trim()) &&
            p.summary.trim().length >= 40 &&
            cvData.skills.length >= 2 &&
            (experienceWithTasks || educationWithContent),
        ),
        hint: "Il faut nom, poste, contact, un résumé, deux compétences et une expérience avec ses tâches (ou une formation).",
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
    if (filteredTemplates.length > 0) {
      scrollToId("modeles");
      return;
    }
    setNotice({ type: "info", text: "Aucun modèle ne correspond à cette recherche. Essaie « ATS », « minimal », « tech » ou « étudiant »." });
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

  const [resetPending, setResetPending] = useState(false);

  const handleReset = () => {
    if (!hasDraft) return;
    setResetPending(true);
  };

  const confirmReset = () => {
    setResetPending(false);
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
      color: "var(--accent)",
      soft: "var(--soft)",
      keywords: "creer nouveau cv formulaire commencer",
      onClick: () => openEditor("form"),
    },
    {
      title: "Partir de tes notes",
      description: "Colle tes faits réels. L'IA les range sans inventer ton parcours.",
      icon: Wand2,
      color: "var(--accent)",
      soft: "var(--soft)",
      keywords: "ia notes prompt generer brouillon",
      onClick: openNotes,
    },
    {
      title: "Importer un CV",
      description: "Lis une image de ton ancien CV, puis corrige les détails à la main.",
      icon: Upload,
      color: "var(--accent)",
      soft: "var(--soft)",
      keywords: "importer image scan photo ancien cv",
      onClick: openImport,
    },
    {
      title: "Vérifier avant envoi",
      description: "Contrôle les manques évidents avant de télécharger ton PDF.",
      icon: ClipboardCheck,
      color: "var(--accent)",
      soft: "var(--soft)",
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
    `rounded-[var(--radius)] px-4 py-2 text-sm font-semibold transition ${
      active ? "bg-[var(--soft)] text-[var(--accent-dark)]" : "text-[var(--muted)] hover:bg-[var(--bg)] hover:text-[var(--ink)]"
    }`;

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[var(--bg)] font-sans text-[var(--ink)]">
      <nav className="sticky top-0 z-50 border-b border-[var(--line)]/80 bg-white/90 backdrop-blur-xl">
        <div className="mx-auto flex min-h-16 w-full max-w-7xl items-center justify-between gap-3 px-4 py-3 md:px-6">
          <button type="button" onClick={() => setView("home")} className="flex min-w-0 items-center gap-3 text-left">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-[var(--ink)] font-serif text-xl font-semibold text-[var(--bg)]">
              C
            </span>
            <span className="min-w-0">
              <span className="block truncate font-serif text-xl font-semibold leading-none tracking-tight">CurriculAI</span>
              <span className="mt-1 hidden text-xs font-medium text-[var(--muted)] sm:block">Un CV honnête, prêt à envoyer</span>
            </span>
          </button>

          <div className="hidden items-center gap-1 lg:flex">
            <button type="button" onClick={() => setView("home")} className={navButtonClass(view === "home")}>Accueil</button>
            <button type="button" onClick={() => scrollToId("modeles")} className={navButtonClass(false)}>Modèles</button>
            <button type="button" onClick={() => openEditor("form")} className={navButtonClass(view === "editor")}>Mon CV</button>
            <button type="button" onClick={() => scrollToId("pourquoi")} className={navButtonClass(false)}>Pourquoi</button>
          </div>

          <div className="flex items-center gap-2">
            <span className="hidden items-center gap-1.5 rounded-md border border-[var(--line)] bg-white px-3 py-1.5 text-xs font-bold text-[var(--accent)] md:inline-flex">
              <ShieldCheck className="h-4 w-4" />
              {savedAt ? `Enregistré ${savedAt}` : "Brouillon local"}
            </span>
            <button
              type="button"
              onClick={() => openEditor("form")}
              className="rounded-md bg-[var(--accent)] px-4 py-3 text-sm font-bold text-white transition hover:bg-[var(--accent-dark)]"
            >
              {hasDraft ? "Continuer" : "Créer"}
            </button>
          </div>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pb-32 pt-5 md:px-6 lg:pb-10">
        {notice && (
          <div
            className={`mb-5 flex animate-fade-up gap-3 rounded-md border p-4 text-sm leading-relaxed ${
              notice.type === "success"
                ? "border-[var(--line)] bg-[var(--soft)] text-[var(--accent-dark)]"
                : notice.type === "error"
                  ? "border-red-200 bg-red-50 text-red-800"
                  : "border-[var(--soft)] bg-[var(--soft)] text-[var(--accent-dark)]"
            }`}
            role="status"
          >
            {notice.type === "success" ? <CheckCircle className="mt-0.5 h-5 w-5 shrink-0" /> : <Info className="mt-0.5 h-5 w-5 shrink-0" />}
            <p className="flex-1">{notice.text}</p>
            <button type="button" aria-label="Fermer le message" onClick={() => setNotice(null)} className="shrink-0 rounded-[var(--radius)] p-1 transition hover:bg-white/60">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {resetPending && (
          <section className="mb-5 rounded-md border border-red-300 bg-red-50 p-4 text-sm leading-relaxed text-red-900" aria-label="Confirmer recommencer">
            <p className="font-bold">Effacer le brouillon actuel et recommencer à zéro ?</p>
            <p className="mt-1">Le modèle choisi restera le même. Cette action efface les informations du formulaire sur cet appareil.</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={confirmReset} className="rounded-md bg-red-700 px-4 py-3 text-sm font-bold text-white transition hover:bg-red-800">
                Oui, recommencer
              </button>
              <button type="button" onClick={() => setResetPending(false)} className="rounded-md border border-[var(--line)] bg-white px-4 py-3 text-sm font-bold text-[var(--ink)] transition hover:border-[var(--accent)]">
                Annuler
              </button>
            </div>
          </section>
        )}

        {view === "home" ? (
          <div>
            <section className="grid grid-cols-1 items-start gap-10 border-b border-[var(--line)] pb-12 pt-4 lg:grid-cols-12 lg:gap-8">
              <div className="min-w-0 lg:col-span-6">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent)]">CV honnête — Montréal</p>
                <h1 className="mt-4 font-serif text-4xl font-semibold leading-[1.05] tracking-tight text-[var(--ink)] md:text-6xl">
                  Un CV qui{" "}
                  <span className="hand-underline">
                    te ressemble
                    <svg viewBox="0 0 220 14" preserveAspectRatio="none" aria-hidden="true">
                      <path d="M3 9 C 55 3, 110 12, 165 6 C 185 4, 205 6, 217 5" fill="none" stroke="var(--accent)" strokeWidth="4" strokeLinecap="round" />
                    </svg>
                  </span>
                  , sans rien inventer.
                </h1>
                <p className="mt-5 max-w-xl text-base leading-relaxed text-[var(--muted)] md:text-lg">
                  Écris ce que tu as vraiment fait. CurriculAI t'aide à le dire clairement, sans ajouter un diplôme,
                  un employeur ou un chiffre que tu n'as pas.
                </p>
                <div className="mt-6 flex flex-wrap gap-3">
                  <button
                    type="button"
                    onClick={() => openEditor("form")}
                    className="rounded-md bg-[var(--accent)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--accent-dark)]"
                  >
                    {hasDraft ? "Continuer mon CV" : "Commencer mon CV"}
                  </button>
                  <button
                    type="button"
                    onClick={openNotes}
                    className="rounded-md border border-[var(--ink)] bg-transparent px-5 py-3 text-sm font-bold text-[var(--ink)] transition hover:bg-white"
                  >
                    Partir de mes notes
                  </button>
                </div>
                <p className="mt-5 text-sm font-semibold text-[var(--ink)]">Sans compte · 10 minutes · PDF texte lisible par les logiciels de tri</p>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]">Ton brouillon reste sur ton appareil. Tu relis chaque phrase avant d'envoyer quoi que ce soit.</p>

              </div>

              <div className="min-w-0 lg:col-span-6 lg:pl-6">
                <SampleCvDocument />
                <p className="mt-3 text-sm leading-relaxed text-[var(--muted)]">
                  Exemple fictif : le texte est inventé, mais chaque phrase pourrait être expliquée en entrevue.
                </p>
              </div>
            </section>

            {hasDraft && (
              <section className="mt-8 rounded-md border border-[var(--line)] bg-[var(--card)] p-5">
                <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Ton brouillon</p>
                    <h2 className="mt-1 font-serif text-2xl font-semibold">
                      {cvData.personalInfo.fullName.trim() || "CV sans nom"} {cvData.personalInfo.jobTitle.trim() ? `— ${cvData.personalInfo.jobTitle}` : ""}
                    </h2>
                    <p className="mt-1 text-sm text-[var(--muted)]">
                      Modèle actuel : {template.name}. Complétude : {checklist.done}/{checklist.total} éléments.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button type="button" onClick={() => openEditor("form")} className="rounded-md bg-[var(--ink)] px-4 py-3 text-sm font-bold text-white transition hover:bg-[var(--accent)]">
                      Continuer
                    </button>
                    <button type="button" onClick={handleExportPdf} disabled={isExportingPdf} className="flex items-center gap-2 rounded-md bg-[var(--accent)] px-4 py-3 text-sm font-bold text-white transition hover:bg-[var(--accent-dark)] disabled:opacity-50">
                      {isExportingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      PDF
                    </button>
                    <button type="button" onClick={handleReset} className="flex items-center gap-2 rounded-md border border-[var(--line)] bg-white px-4 py-3 text-sm font-bold text-[var(--muted)] transition hover:border-red-300 hover:text-red-700">
                      <RotateCcw className="h-4 w-4" />
                      Recommencer
                    </button>
                  </div>
                </div>
              </section>
            )}

            <section className="grid grid-cols-1 gap-10 py-12 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-7">
                <h2 className="font-serif text-3xl font-semibold tracking-tight">Par où commencer</h2>
                <p className="mt-2 max-w-xl text-sm leading-relaxed text-[var(--muted)]">
                  Quatre entrées, selon ce que tu as déjà sous la main : une page blanche, des notes, un ancien CV ou un brouillon à vérifier.
                </p>
                <div className="mt-6 border-t border-[var(--line)]">
                  {filteredActions.map((action, index) => (
                    <button
                      key={action.title}
                      type="button"
                      onClick={action.onClick}
                      className="group grid w-full grid-cols-[2rem_1fr_auto] items-baseline gap-3 border-b border-[var(--line)] py-4 text-left transition hover:bg-white"
                    >
                      <span className="font-serif text-lg text-[var(--accent)]">{index + 1}</span>
                      <span>
                        <span className="block text-base font-bold text-[var(--ink)]">{action.title}</span>
                        <span className="mt-1 block text-sm leading-relaxed text-[var(--muted)]">{action.description}</span>
                      </span>
                      <ArrowRight className="h-5 w-5 shrink-0 text-[var(--muted)] transition group-hover:translate-x-1 group-hover:text-[var(--accent)]" />
                    </button>
                  ))}
                  {filteredActions.length === 0 && filteredTemplates.length === 0 && (
                    <p className="border-b border-[var(--line)] py-4 text-sm text-[var(--muted)]">
                      Rien ne correspond à « {query} ». Efface la recherche pour tout revoir.
                    </p>
                  )}
                </div>
              </div>

              <aside id="avant-apres" className="min-w-0 scroll-mt-24 lg:col-span-5">
                <div className="rounded-md border border-[var(--line)] bg-[var(--card)] p-5">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Avant / après</p>
                  <h3 className="mt-2 font-serif text-2xl font-semibold">La même tâche, dite plus clairement</h3>
                  <p className="mt-4 text-sm font-bold text-[var(--muted)]">Avant</p>
                  <p className="mt-1 border-l-2 border-[var(--line)] pl-3 text-sm leading-relaxed text-[var(--muted)]">
                    « Je faisais la caisse et j'aidais les clients quand ils avaient besoin. »
                  </p>
                  <p className="mt-4 text-sm font-bold text-[var(--accent)]">Après</p>
                  <p className="mt-1 border-l-2 border-[var(--accent)] pl-3 text-sm font-semibold leading-relaxed text-[var(--ink)]">
                    « Accueillir les clients, encaisser les paiements et répondre aux questions au comptoir. »
                  </p>
                  <p className="mt-4 text-sm leading-relaxed text-[var(--muted)]">
                    Même fait. Phrase plus claire. Rien d'ajouté : pas de chiffre, pas de titre gonflé, pas d'expérience inventée.
                  </p>
                </div>
              </aside>
            </section>

            <section id="modeles" className="scroll-mt-24 border-t border-[var(--line)] py-12">
              <div className="flex flex-wrap items-end justify-between gap-4">
                <div className="max-w-2xl">
                  <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Modèles</p>
                  <h2 className="mt-2 font-serif text-3xl font-semibold tracking-tight">Six mises en page sobres, même contenu</h2>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">
                    Six styles, du plus sobre au plus coloré. Changer de modèle ne touche pas à ton texte; ça change seulement la page et le PDF.
                  </p>
                </div>
                <button type="button" onClick={() => setQuery("")} className="rounded-md border border-[var(--line)] bg-white px-4 py-2 text-sm font-bold text-[var(--ink)] transition hover:border-[var(--accent)]">
                  Tout voir
                </button>
              </div>

                <form onSubmit={handleSearchSubmit} className="mt-6 max-w-xl">
                  <label htmlFor="template-search" className="text-sm font-bold text-[var(--ink)]">
                    Tu cherches un style en particulier ?
                  </label>
                  <div className="mt-2 flex items-center gap-2 rounded-md border border-[var(--line)] bg-white p-1.5">
                    <Search className="ml-2 h-5 w-5 shrink-0 text-[var(--muted)]" />
                    <input
                      id="template-search"
                      value={query}
                      onChange={(event) => setQuery(event.target.value)}
                      className="min-w-0 flex-1 bg-transparent px-1 py-2 text-sm text-[var(--ink)] outline-none placeholder:text-[var(--muted)]"
                      placeholder="ATS, minimal, tech..."
                      aria-label="Rechercher un modèle de CV"
                    />
                    {query && (
                      <button type="button" aria-label="Effacer la recherche" onClick={() => setQuery("")} className="rounded-md p-2 text-[var(--muted)] transition hover:bg-[var(--bg)] hover:text-[var(--ink)]">
                        <X className="h-4 w-4" />
                      </button>
                    )}
                    <button type="submit" className="shrink-0 rounded-md bg-[var(--ink)] px-4 py-3 text-sm font-bold text-white transition hover:bg-[var(--accent)]">
                      Chercher
                    </button>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                    {["ATS", "Sapin", "Ardoise", "Bordeaux", "Terracotta", "Anthracite"].map((chip) => (
                      <button
                        key={chip}
                        type="button"
                        onClick={() => setQuery(chip)}
                        className="font-semibold text-[var(--accent)] underline decoration-[var(--line)] underline-offset-4 transition hover:decoration-[var(--accent)]"
                      >
                        {chip}
                      </button>
                    ))}
                  </div>
                </form>
              {filteredTemplates.length > 0 ? (
                <div className="mt-8 grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-12">
                  {filteredTemplates.map((item, index) => {
                    const selected = item.id === template.id;
                    const span = index === 0 ? "xl:col-span-5" : index === 1 ? "xl:col-span-4" : index === 2 ? "xl:col-span-3" : "xl:col-span-4";
                    return (
                      <article
                        key={item.id}
                        className={`rounded-md border bg-[var(--card)] p-4 ${span} ${selected ? "border-[var(--accent)]" : "border-[var(--line)]"}`}
                      >
                        <TemplateMini template={item} />
                        <div className="mt-4 flex items-start justify-between gap-3">
                          <div>
                            <h3 className="font-serif text-lg font-semibold">{item.name}</h3>
                            <p className="mt-1 text-sm leading-relaxed text-[var(--muted)]">{item.description}</p>
                          </div>
                          {selected && <span className="shrink-0 rounded-sm border border-[var(--accent)] px-2 py-1 text-[11px] font-bold text-[var(--accent)]">Actuel</span>}
                        </div>
                        <div className="mt-4 flex items-center justify-between gap-3">
                          <span className="flex gap-1.5" aria-hidden="true">
                            <span className="h-3 w-3 rounded-sm border border-[var(--line)]" style={{ backgroundColor: item.primary }} />
                            <span className="h-3 w-3 rounded-sm border border-[var(--line)]" style={{ backgroundColor: item.secondary }} />
                            <span className="h-3 w-3 rounded-sm border border-[var(--line)]" style={{ backgroundColor: item.accent }} />
                          </span>
                          <button
                            type="button"
                            onClick={() => selectTemplate(item)}
                            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-bold text-white transition hover:bg-[var(--accent-dark)]"
                          >
                            {selected ? "Ouvrir" : "Utiliser"}
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              ) : (
                <div className="mt-8 rounded-md border border-dashed border-[var(--line)] bg-white p-6">
                  <p className="font-bold">Aucun modèle trouvé pour « {query} »</p>
                  <p className="mt-1 text-sm text-[var(--muted)]">Essaie ATS, sapin, ardoise, bordeaux, terracotta ou anthracite.</p>
                  <button type="button" onClick={() => setQuery("")} className="mt-4 rounded-md bg-[var(--ink)] px-4 py-2 text-sm font-bold text-white">
                    Effacer la recherche
                  </button>
                </div>
              )}
            </section>

            <section id="pourquoi" className="scroll-mt-24 grid grid-cols-1 gap-8 border-t border-[var(--line)] py-12 lg:grid-cols-12">
              <div className="min-w-0 lg:col-span-5">
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-[var(--accent)]">Pourquoi j'ai créé ça</p>
                <h2 className="mt-3 font-serif text-3xl font-semibold leading-tight tracking-tight">
                  Je voulais un CV que je pouvais défendre en entrevue.
                </h2>
              </div>
              <div className="min-w-0 lg:col-span-7">
                <p className="text-base leading-relaxed text-[var(--ink)]">
                  Je suis étudiant à Montréal et je postule à des emplois de soir. J'ai vu des générateurs de CV
                  inventer des diplômes et des chiffres qui sonnent bien, mais qui ne sont pas vrais.
                </p>
                <p className="mt-3 text-base leading-relaxed text-[var(--ink)]">
                  J'ai créé CurriculAI pour m'aider à écrire clairement ce que j'ai vraiment fait — et pour que
                  d'autres étudiants puissent faire la même chose sans gonfler leur parcours.
                </p>
                <p className="mt-4 font-serif text-lg italic text-[var(--accent)]">— Beni Madimba Yombo, Montréal</p>
                <div className="mt-6 border-t border-[var(--line)] pt-4">
                  <p className="text-sm font-bold">Ce que l'IA ne fera pas ici</p>
                  <ul className="mt-2 space-y-1 text-sm leading-relaxed text-[var(--muted)]">
                    <li>Inventer un diplôme, un employeur, une date ou un chiffre.</li>
                    <li>Remplacer ton texte sans te montrer la proposition.</li>
                    <li>Envoyer ton CV à ta place.</li>
                  </ul>
                </div>
              </div>
            </section>
          </div>
        ) : (
          <div className="space-y-5">
            <section className="animate-fade-up rounded-md border border-[var(--line)]/80 bg-white p-4 md:p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="flex items-center gap-3">
                  <button type="button" onClick={() => setView("home")} className="flex h-10 w-10 items-center justify-center rounded-[var(--radius)] border border-[var(--line)] bg-white text-[var(--muted)] transition hover:border-[var(--accent)] hover:text-[var(--accent-dark)]" aria-label="Retour à l'accueil">
                    <Home className="h-5 w-5" />
                  </button>
                  <div>
                    <h1 className="text-xl font-extrabold tracking-tight">Mon CV</h1>
                    <p className="text-sm text-[var(--muted)]">Modèle : {template.name}{savedAt ? ` · Enregistré à ${savedAt}` : ""}</p>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={handleReset} className="flex items-center gap-2 rounded-[var(--radius)] border border-[var(--line)] bg-white px-4 py-3 text-sm font-bold text-[var(--muted)] transition hover:border-red-200 hover:text-red-600">
                    <RotateCcw className="h-4 w-4" />
                    Recommencer
                  </button>
                  <button type="button" onClick={handleExportPdf} disabled={isExportingPdf} className="hidden items-center gap-2 rounded-[var(--radius)] bg-[var(--accent)] px-5 py-3 text-sm font-bold text-white transition hover:bg-[var(--accent-dark)] disabled:opacity-50 lg:flex">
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
                      className={`flex shrink-0 items-center gap-2 rounded-[var(--radius)] border px-3 py-2 text-xs font-bold transition ${
                        selected ? "border-[var(--accent)] bg-[var(--soft)] text-[var(--accent-dark)]" : "border-[var(--line)] bg-white text-[var(--muted)] hover:border-[var(--accent)]"
                      }`}
                    >
                      <span className="h-3 w-3 rounded-[var(--radius)]" style={{ backgroundColor: item.primary }} />
                      {item.name}
                    </button>
                  );
                })}
              </div>
            </section>

            <div className="grid grid-cols-2 gap-2 rounded-md border border-[var(--line)] bg-white p-2 xl:hidden" role="tablist" aria-label="Choisir la vue mobile">
              <button
                type="button"
                role="tab"
                aria-selected={mobileView === "form"}
                onClick={() => setMobileView("form")}
                className={`rounded-2xl px-4 py-3 text-sm font-bold transition ${mobileView === "form" ? "bg-[var(--accent)] text-white" : "bg-[var(--bg)] text-[var(--muted)]"}`}
              >
                Formulaire
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileView === "preview"}
                onClick={() => setMobileView("preview")}
                className={`rounded-2xl px-4 py-3 text-sm font-bold transition ${mobileView === "preview" ? "bg-[var(--accent)] text-white" : "bg-[var(--bg)] text-[var(--muted)]"}`}
              >
                Aperçu
              </button>
            </div>

            <div className="flex flex-col gap-5 xl:flex-row">
              <section className={`${mobileView === "form" ? "block" : "hidden"} w-full rounded-md border border-[var(--line)]/80 bg-white p-5 sm:p-6 md:p-8 xl:block xl:max-w-2xl xl:flex-1`}>
                <CVForm data={cvData} onChange={setCvData} />
              </section>

              <div className={`${mobileView === "preview" ? "block" : "hidden"} w-full space-y-5 xl:block xl:w-[660px]`}>
                <section className="rounded-md border border-[var(--line)]/80 bg-white p-5">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="flex items-center gap-2 font-extrabold">
                        <ClipboardCheck className="h-5 w-5 text-[var(--accent)]" />
                        Avant d'envoyer
                      </h2>
                      <p className="mt-1 text-sm text-[var(--muted)]">Complétude du brouillon, pas une note de qualité inventée.</p>
                    </div>
                    <span className="rounded-[var(--radius)] bg-[var(--soft)] px-3 py-1 text-sm font-extrabold text-[var(--accent-dark)]">{checklist.percent} %</span>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-[var(--radius)] bg-[var(--bg)]">
                    <div className="h-full rounded-[var(--radius)] bg-[var(--accent)] transition-all duration-500" style={{ width: `${checklist.percent}%` }} />
                  </div>
                  <ul className="mt-4 space-y-2.5">
                    {checklist.items.map((item) => (
                      <li key={item.label} className="flex gap-2.5 text-sm">
                        <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[var(--radius)] ${item.done ? "bg-[var(--soft)] text-[var(--accent-dark)]" : "bg-[var(--soft)] text-[var(--muted)]"}`}>
                          {item.done ? <CheckCircle className="h-4 w-4" /> : <Info className="h-4 w-4" />}
                        </span>
                        <span>
                          <span className="font-bold">{item.label}</span>
                          {!item.done && <span className="block text-xs leading-relaxed text-[var(--muted)]">{item.hint}</span>}
                        </span>
                      </li>
                    ))}
                  </ul>
                </section>

                <section id="apercu" className="no-print rounded-md border border-[var(--line)]/80 bg-white p-3 sm:p-4 md:p-5">
                  <div className="mb-3 px-1">
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.14em] text-[var(--ink)]">Aperçu</h2>
                    <p className="mt-1 text-xs leading-relaxed text-[var(--muted)]">
                      Sur téléphone, la page s'ajuste à l'écran. La page est ajustée à la largeur de ton écran.
                    </p>
                  </div>
                  <ResponsivePreview data={cvData} template={template} />
                </section>
              </div>
            </div>
          </div>
        )}
      </main>

      <footer className="hidden border-t border-[var(--line)] bg-white px-4 py-5 text-center lg:block">
        <p className="text-xs leading-relaxed text-[var(--muted)]">
          Conçu par <span className="font-bold text-[var(--accent-dark)]">Beni Madimba Yombo</span> à Montréal.
          Tes informations restent dans ton navigateur; relis toujours ton CV avant de l'envoyer.
        </p>
      </footer>

      <nav className="fixed inset-x-3 bottom-3 z-50 grid grid-cols-4 gap-1 rounded-md border border-[var(--line)] bg-white/95 p-1.5 backdrop-blur lg:hidden" aria-label="Navigation mobile">
        <button type="button" onClick={() => setView("home")} className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold ${view === "home" ? "bg-[var(--soft)] text-[var(--accent-dark)]" : "text-[var(--muted)]"}`}>
          <Home className="h-5 w-5" />
          Accueil
        </button>
        <button type="button" onClick={() => scrollToId("modeles")} className="flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold text-[var(--muted)]">
          <LayoutTemplate className="h-5 w-5" />
          Modèles
        </button>
        <button type="button" onClick={() => openEditor("form")} className={`flex flex-col items-center gap-1 rounded-2xl px-2 py-2 text-[11px] font-bold ${view === "editor" ? "bg-[var(--soft)] text-[var(--accent-dark)]" : "text-[var(--muted)]"}`}>
          <FileText className="h-5 w-5" />
          Mon CV
        </button>
        <button type="button" onClick={handleExportPdf} disabled={isExportingPdf} className="flex flex-col items-center gap-1 rounded-2xl bg-[var(--accent)] px-2 py-2 text-[11px] font-bold text-white disabled:opacity-50">
          {isExportingPdf ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
          PDF
        </button>
      </nav>
    </div>
  );
}
