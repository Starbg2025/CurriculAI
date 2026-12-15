import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { CheckCircle, Download, FileText, Info, Loader2, Minus, Plus, RotateCcw, ShieldCheck } from "lucide-react";
import { CVForm } from "./components/CVForm";
import { CVPreview } from "./components/CVPreview";
import { initialCVData, type CVData } from "./types";
import { hasCvContent, normalizeCVData, stripMarkdownLite } from "./lib/textCleanup";

const STORAGE_KEY = "curriculai-cv-v1";

type Notice = {
  type: "success" | "error" | "info";
  text: string;
};

function loadSavedCv(): CVData {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return initialCVData;
    return normalizeCVData(JSON.parse(raw), { preserveEmptyEntries: true });
  } catch {
    return initialCVData;
  }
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

async function exportTextPdf(data: CVData) {
  const { jsPDF } = await import("jspdf");
  const name = pdfText(data.personalInfo.fullName) || "CV";
  const jobTitle = pdfText(data.personalInfo.jobTitle);
  const pdf = new jsPDF({ unit: "mm", format: "a4" });
  const pageWidth = 210;
  const margin = 14;
  const contentWidth = pageWidth - margin * 2;
  let y = 46;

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
      pdf.setTextColor(120, 113, 108);
      pdf.text(`CV — ${name}`, margin, 12);
      pdf.setDrawColor(231, 229, 228);
      pdf.line(margin, 14, pageWidth - margin, 14);
    }
  };

  const addParagraph = (text: string, size = 10, lineHeight = 5.2, color: [number, number, number] = [51, 65, 85]) => {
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
        pdf.setTextColor(125, 146, 116);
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
    pdf.setTextColor(62, 78, 80);
    pdf.text(title.toUpperCase(), margin, y);
    y += 2.5;
    pdf.setDrawColor(220, 230, 214);
    pdf.setLineWidth(0.35);
    pdf.line(margin, y, pageWidth - margin, y);
    y += 6;
  };

  pdf.setFillColor(62, 78, 80);
  pdf.rect(0, 0, pageWidth, 36, "F");
  pdf.setFont("helvetica", "bold");
  pdf.setFontSize(22);
  pdf.setTextColor(255, 255, 255);
  pdf.text(name, margin, 16);

  if (jobTitle) {
    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(9.5);
    pdf.setTextColor(220, 230, 214);
    pdf.text(jobTitle.toUpperCase(), margin, 23);
  }

  const contact = [
    data.personalInfo.email,
    data.personalInfo.phone,
    data.personalInfo.location,
    data.personalInfo.website,
  ]
    .map(pdfText)
    .filter(Boolean)
    .join("  •  ");

  if (contact) {
    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(8.5);
    pdf.setTextColor(245, 245, 244);
    const contactLines = pdf.splitTextToSize(contact, contentWidth) as string[];
    pdf.text(contactLines.slice(0, 2), margin, 30);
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
      pdf.setTextColor(15, 23, 42);
      pdf.text(pdfText(exp.position) || "Expérience", margin, y);
      y += 5;

      const meta = [pdfText(exp.company), dateRange(exp.startDate, exp.endDate)].filter(Boolean).join("  •  ");
      if (meta) {
        pdf.setFont("helvetica", "normal");
        pdf.setFontSize(9.3);
        pdf.setTextColor(120, 113, 108);
        pdf.text(meta, margin, y);
        y += 5.5;
      }

      const lines = pdfLines(exp.description);
      if (lines.length > 1) {
        lines.forEach(addBullet);
      } else if (lines.length === 1) {
        addParagraph(lines[0], 9.8, 5.1);
      }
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
      pdf.setTextColor(15, 23, 42);
      pdf.text(pdfText(edu.degree) || "Formation", margin, y);
      y += 5;
      const meta = [pdfText(edu.school), dateRange(edu.startDate, edu.endDate)].filter(Boolean).join("  •  ");
      if (meta) addParagraph(meta, 9.3, 4.8, [120, 113, 108]);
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

function ResponsivePreview({ data }: { data: CVData }) {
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
      if (containerWidth > 0) {
        setFitScale(Math.min(1, containerWidth / baseWidth));
      }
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
  }, [data]);

  return (
    <div>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-semibold text-stone-600">
          {zoom === 1 ? "Page ajustée à l'écran" : "Zoome et fais défiler pour lire les détails"}
        </p>
        <div className="flex items-center gap-1 rounded-full border border-stone-300 bg-white p-1">
          <button
            type="button"
            onClick={() => setZoom(1)}
            className="rounded-full px-3 py-1.5 text-[11px] font-bold text-stone-600 transition hover:bg-[#F3F6EF] hover:text-slate-900"
          >
            Ajuster
          </button>
          <button
            type="button"
            aria-label="Réduire l'aperçu"
            onClick={() => setZoom((value) => Math.max(1, Number((value - 0.4).toFixed(1))))}
            disabled={zoom <= 1}
            className="flex h-8 w-8 items-center justify-center rounded-full text-stone-600 transition hover:bg-[#F3F6EF] disabled:opacity-40"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="min-w-11 text-center text-[11px] font-bold text-stone-600">{Math.round(zoom * 100)} %</span>
          <button
            type="button"
            aria-label="Agrandir l'aperçu"
            onClick={() => setZoom((value) => Math.min(2.6, Number((value + 0.4).toFixed(1))))}
            disabled={zoom >= 2.6}
            className="flex h-8 w-8 items-center justify-center rounded-full text-stone-600 transition hover:bg-[#F3F6EF] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      <div ref={containerRef} className="max-h-[72vh] overflow-auto rounded-2xl bg-[#DDD8C9] p-2 sm:p-3">
        <div
          className="mx-auto"
          style={{
            width: baseWidth * scale,
            height: pageHeight * scale,
          }}
        >
          <div
            ref={pageRef}
            style={{
              width: baseWidth,
              transform: `scale(${scale})`,
              transformOrigin: "top left",
            }}
          >
            <CVPreview data={data} />
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  const [initialData] = useState<CVData>(loadSavedCv);
  const [cvData, setCvData] = useState<CVData>(initialData);
  const [isExportingPdf, setIsExportingPdf] = useState(false);
  const [savedAt, setSavedAt] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<"form" | "preview">("form");
  const [notice, setNotice] = useState<Notice | null>(() =>
    hasCvContent(initialData)
      ? { type: "info", text: "Brouillon restauré depuis cet appareil. Tu peux continuer où tu étais rendu." }
      : null,
  );

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(cvData));
      setSavedAt(
        new Date().toLocaleTimeString("fr-CA", {
          hour: "2-digit",
          minute: "2-digit",
        }),
      );
    } catch {
      setSavedAt(null);
    }
  }, [cvData]);

  const handleExportPdf = async () => {
    if (!cvData.personalInfo.fullName.trim()) {
      setNotice({ type: "error", text: "Ajoute ton nom complet avant de télécharger le PDF." });
      return;
    }
    if (!hasCvContent(cvData)) {
      setNotice({ type: "error", text: "Ton CV est encore vide. Ajoute au moins une expérience, une formation ou des compétences." });
      return;
    }

    setIsExportingPdf(true);
    setNotice(null);
    try {
      await exportTextPdf(cvData);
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
    if (!hasCvContent(cvData)) return;
    if (!window.confirm("Effacer le brouillon actuel et recommencer à zéro ?")) return;
    setCvData(initialCVData);
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Le formulaire est déjà vidé; le stockage local n'est pas critique ici.
    }
    setNotice({ type: "success", text: "Brouillon effacé. Tu peux recommencer avec tes vraies informations." });
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#F7F3EA] font-sans text-slate-800">
      <nav className="sticky top-0 z-50 flex min-h-16 items-center justify-between gap-3 border-b border-stone-200 bg-white/95 px-4 py-3 backdrop-blur md:px-8">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#3E4E50]">
            <FileText className="h-5 w-5 text-white" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-lg font-bold leading-none tracking-tight text-slate-900 md:text-xl">CurriculAI</h1>
            <p className="mt-1 hidden text-xs font-medium text-stone-500 sm:block">Un CV honnête, prêt à envoyer</p>
          </div>
        </div>

        <div className="flex items-center gap-2 md:gap-3">
          <button
            type="button"
            onClick={handleReset}
            className="flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-3 py-2 text-xs font-bold text-stone-600 transition hover:border-stone-300 hover:text-slate-900"
            aria-label="Recommencer le CV"
          >
            <RotateCcw className="h-4 w-4" />
            <span className="hidden md:inline">Recommencer</span>
          </button>
          <button
            type="button"
            onClick={handleExportPdf}
            disabled={isExportingPdf}
            className="flex items-center gap-2 rounded-xl bg-[#3E4E50] px-4 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-[#2F3D3F] active:scale-95 disabled:opacity-50 md:px-6 md:text-sm"
          >
            {isExportingPdf ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4 shrink-0" />}
            <span className="hidden sm:inline">Télécharger le PDF</span>
            <span className="sm:hidden">PDF</span>
          </button>
        </div>
      </nav>

      <main className="mx-auto flex w-full max-w-[1500px] flex-1 flex-col gap-6 p-4 md:p-6">
        <section className="rounded-3xl border border-[#E3DCCB] bg-white p-6 shadow-sm md:p-8">
          <div className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
            <div className="max-w-3xl">
              <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#7D9274]">Créé à Montréal</p>
              <h2 className="font-serif text-3xl font-semibold leading-tight text-slate-900 md:text-4xl">
                Un CV propre, sans inventer ton parcours.
              </h2>
              <p className="mt-3 max-w-2xl text-sm leading-relaxed text-stone-600 md:text-base">
                Écris ce que tu as vraiment fait. CurriculAI t'aide à formuler, à ranger et à exporter,
                mais il ne doit pas fabriquer de diplôme, d'employeur ou de chiffre à ta place.
              </p>
            </div>
            <div className="flex flex-wrap gap-2 text-xs font-semibold text-stone-600">
              <span className="rounded-full bg-[#F3F6EF] px-3 py-1.5">Aucun compte</span>
              <span className="rounded-full bg-[#F3F6EF] px-3 py-1.5">Aperçu en direct</span>
              <span className="rounded-full bg-[#F3F6EF] px-3 py-1.5">PDF texte léger</span>
            </div>
          </div>

          <div className="mt-5 flex flex-wrap items-center gap-3 text-xs text-stone-500">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#7D9274]" />
              Ton brouillon reste sur ton appareil{savedAt ? ` — enregistré à ${savedAt}` : ""}.
            </span>
            <span>L'IA reçoit seulement le texte que tu lui demandes de formuler.</span>
          </div>

          {notice && (
            <div
              className={`mt-5 flex gap-3 rounded-2xl border p-4 text-sm leading-relaxed ${
                notice.type === "success"
                  ? "border-[#C9D8C0] bg-[#F0F6EA] text-[#35502E]"
                  : notice.type === "error"
                    ? "border-red-200 bg-red-50 text-red-800"
                    : "border-[#E7DCC3] bg-[#FBF6E9] text-[#66552A]"
              }`}
              role="status"
            >
              {notice.type === "success" ? (
                <CheckCircle className="mt-0.5 h-5 w-5 shrink-0" />
              ) : (
                <Info className="mt-0.5 h-5 w-5 shrink-0" />
              )}
              <p>{notice.text}</p>
            </div>
          )}
        </section>

        <div className="grid grid-cols-2 gap-2 rounded-2xl border border-stone-200 bg-white p-2 shadow-sm xl:hidden" role="tablist" aria-label="Choisir la vue mobile">
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === "form"}
            onClick={() => setMobileView("form")}
            className={`rounded-xl px-4 py-3 text-sm font-bold transition ${
              mobileView === "form" ? "bg-[#3E4E50] text-white" : "bg-[#F7F3EA] text-stone-600"
            }`}
          >
            Formulaire
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mobileView === "preview"}
            onClick={() => setMobileView("preview")}
            className={`rounded-xl px-4 py-3 text-sm font-bold transition ${
              mobileView === "preview" ? "bg-[#3E4E50] text-white" : "bg-[#F7F3EA] text-stone-600"
            }`}
          >
            Aperçu
          </button>
        </div>

        <div className="flex flex-col gap-6 xl:flex-row">
          <section
            className={`${mobileView === "form" ? "block" : "hidden"} w-full rounded-3xl border border-stone-200 bg-white p-5 shadow-sm sm:p-6 md:p-8 xl:block xl:max-w-2xl xl:flex-1`}
          >
            <CVForm data={cvData} onChange={setCvData} />
          </section>

          <section
            id="apercu"
            className={`${mobileView === "preview" ? "block" : "hidden"} no-print w-full rounded-3xl border border-[#DDD8C9] bg-[#ECE8DC] p-3 shadow-sm sm:p-4 md:p-6 xl:block xl:w-[640px]`}
          >
            <div className="mb-4 px-1">
              <h2 className="text-sm font-bold uppercase tracking-[0.14em] text-[#3E4E50]">Aperçu</h2>
              <p className="mt-1 text-xs leading-relaxed text-stone-600">
                Sur téléphone, la page s'ajuste à l'écran. Utilise le zoom pour lire les détails.
                Le PDF garde les mêmes informations, dans une mise en page texte propre et légère.
              </p>
            </div>
            <ResponsivePreview data={cvData} />
          </section>
        </div>
      </main>

      <footer className="border-t border-stone-200 bg-white px-4 py-4 text-center">
        <p className="text-xs leading-relaxed text-stone-500">
          Conçu par <span className="font-bold text-[#5F7557]">Beni Madimba Yombo</span> à Montréal.
          Tes informations restent dans ton navigateur; relis toujours ton CV avant de l'envoyer.
        </p>
      </footer>
    </div>
  );
}
